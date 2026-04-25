package services

import (
	"encoding/json"
	"fmt"
	"miretiro/models"
	"net/http"
	"strconv"
	"sync"
	"time"
)

type cacheEntry struct {
	price     float64
	timestamp time.Time
}

type PriceService struct {
	cache sync.Map
}

const cacheTTL = 5 * time.Minute

func (s *PriceService) GetPrice(asset models.Asset) (float64, error) {
	querySymbol := asset.Underlying
	if querySymbol == "" {
		querySymbol = asset.Symbol
	}

	// Check cache
	if entry, ok := s.cache.Load(querySymbol); ok {
		ce := entry.(cacheEntry)
		if time.Since(ce.timestamp) < cacheTTL {
			// Apply ratio to cached price too
			ratio := asset.Ratio
			if ratio <= 0 {
				ratio = 1
			}
			return ce.price / ratio, nil
		}
	}

	price, err := func() (float64, error) {
		switch asset.Type {
		case models.Crypto:
			return s.getBinancePrice(querySymbol)
		default:
			return s.getYahooPrice(querySymbol)
		}
	}()
	if err != nil {
		return 0, err
	}

	// Store in cache (store the raw price before ratio)
	s.cache.Store(querySymbol, cacheEntry{
		price:     price,
		timestamp: time.Now(),
	})

	// Apply ratio if specified and > 0, otherwise default to 1 (no change)
	ratio := asset.Ratio
	if ratio <= 0 {
		ratio = 1
	}

	return price / ratio, nil
}

func (s *PriceService) getBinancePrice(symbol string) (float64, error) {
	// Binance symbols are like BTCUSDT
	resp, err := http.Get(fmt.Sprintf("https://api.binance.com/api/v3/ticker/price?symbol=%sUSDT", symbol))
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("binance API error: %d", resp.StatusCode)
	}

	var data struct {
		Price string `json:"price"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return 0, err
	}

	return strconv.ParseFloat(data.Price, 64)
}

func (s *PriceService) getYahooPrice(symbol string) (float64, error) {
	// Use v8/finance/chart which is typically more reliable for unofficial access
	url := fmt.Sprintf("https://query1.finance.yahoo.com/v8/finance/chart/%s?interval=1m&range=1d", symbol)

	client := &http.Client{}
	req, _ := http.NewRequest("GET", url, nil)
	req.Header.Set("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")

	resp, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("yahoo Finance API error: %d", resp.StatusCode)
	}

	var data struct {
		Chart struct {
			Result []struct {
				Meta struct {
					RegularMarketPrice float64 `json:"regularMarketPrice"`
				} `json:"meta"`
			} `json:"result"`
			Error interface{} `json:"error"`
		} `json:"chart"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return 0, err
	}

	if data.Chart.Error != nil {
		return 0, fmt.Errorf("yahoo API inner error: %v", data.Chart.Error)
	}

	if len(data.Chart.Result) == 0 {
		return 0, fmt.Errorf("symbol not found on Yahoo: %s", symbol)
	}

	return data.Chart.Result[0].Meta.RegularMarketPrice, nil
}
func (s *PriceService) GetHistoricalPrices(asset models.Asset, start, end int64) (map[string]float64, error) {
	querySymbol := asset.Underlying
	if querySymbol == "" {
		querySymbol = asset.Symbol
	}

	// Yahoo Finance history API: /v8/finance/chart/AAPL?period1=1609459200&period2=1640995200&interval=1mo
	url := fmt.Sprintf("https://query1.finance.yahoo.com/v8/finance/chart/%s?period1=%d&period2=%d&interval=1mo", querySymbol, start, end)

	client := &http.Client{}
	req, _ := http.NewRequest("GET", url, nil)
	req.Header.Set("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")

	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("yahoo Finance API error: %d", resp.StatusCode)
	}

	var data struct {
		Chart struct {
			Result []struct {
				Timestamp  []int64 `json:"timestamp"`
				Indicators struct {
					Quote []struct {
						Close []float64 `json:"close"`
					} `json:"quote"`
					Adjclose []struct {
						Adjclose []float64 `json:"adjclose"`
					} `json:"adjclose"`
				} `json:"indicators"`
			} `json:"result"`
			Error interface{} `json:"error"`
		} `json:"chart"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return nil, err
	}

	if len(data.Chart.Result) == 0 {
		return nil, fmt.Errorf("no historical data found for symbol: %s", querySymbol)
	}

	res := data.Chart.Result[0]
	prices := make(map[string]float64)

	if len(res.Timestamp) > 0 && len(res.Indicators.Adjclose) > 0 {
		adjCloses := res.Indicators.Adjclose[0].Adjclose
		for i, ts := range res.Timestamp {
			if i < len(adjCloses) {
				price := adjCloses[i]
				if price <= 0 {
					// Fallback to regular close if adjclose is empty/invalid
					if len(res.Indicators.Quote) > 0 && len(res.Indicators.Quote[0].Close) > i {
						price = res.Indicators.Quote[0].Close[i]
					}
				}

				if price > 0 {
					// Apply ratio if specified
					ratio := asset.Ratio
					if ratio <= 0 {
						ratio = 1
					}
					price = price / ratio

					t := time.Unix(ts, 0)
					key := t.Format("2006-01") // Month basis
					prices[key] = price
				}
			}
		}
	}

	return prices, nil
}
