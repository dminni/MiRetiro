package handlers

import (
	"fmt"
	"miretiro/database"
	"miretiro/models"
	"miretiro/services"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

var priceService = &services.PriceService{}

// Exchanges
func GetExchanges(c *gin.Context) {
	exchanges := make([]models.Exchange, 0)
	database.DB.Find(&exchanges)
	c.JSON(http.StatusOK, exchanges)
}

func CreateExchange(c *gin.Context) {
	var exchange models.Exchange
	if err := c.ShouldBindJSON(&exchange); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	database.DB.Create(&exchange)
	c.JSON(http.StatusCreated, exchange)
}

func UpdateExchange(c *gin.Context) {
	id := c.Param("id")
	var exchange models.Exchange
	if err := database.DB.First(&exchange, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Exchange not found"})
		return
	}
	if err := c.ShouldBindJSON(&exchange); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	database.DB.Save(&exchange)
	c.JSON(http.StatusOK, exchange)
}

func DeleteExchange(c *gin.Context) {
	id := c.Param("id")
	database.DB.Delete(&models.Exchange{}, id)
	c.JSON(http.StatusOK, gin.H{"message": "Exchange deleted"})
}

// Assets
func GetAssets(c *gin.Context) {
	assets := make([]models.Asset, 0)
	database.DB.Find(&assets)
	c.JSON(http.StatusOK, assets)
}

func CreateAsset(c *gin.Context) {
	var asset models.Asset
	if err := c.ShouldBindJSON(&asset); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Validation: Check if price can be fetched
	if _, err := priceService.GetPrice(asset); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("No se pudo obtener la cotización para el símbolo/subyacente ingresado: %v", err)})
		return
	}

	database.DB.Create(&asset)
	c.JSON(http.StatusCreated, asset)
}

func UpdateAsset(c *gin.Context) {
	id := c.Param("id")
	var asset models.Asset
	if err := database.DB.First(&asset, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Asset not found"})
		return
	}
	if err := c.ShouldBindJSON(&asset); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Validation: Check if price can be fetched
	if _, err := priceService.GetPrice(asset); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("No se pudo obtener la cotización para el símbolo/subyacente ingresado: %v", err)})
		return
	}

	database.DB.Save(&asset)
	c.JSON(http.StatusOK, asset)
}

func DeleteAsset(c *gin.Context) {
	id := c.Param("id")
	database.DB.Delete(&models.Asset{}, id)
	c.JSON(http.StatusOK, gin.H{"message": "Asset deleted"})
}

// Portfolios
func GetPortfolios(c *gin.Context) {
	portfolios := make([]models.Portfolio, 0)
	database.DB.Preload("Assets.Asset").Preload("Assets.Exchange").Find(&portfolios)
	c.JSON(http.StatusOK, portfolios)
}

func CreatePortfolio(c *gin.Context) {
	var portfolio models.Portfolio
	if err := c.ShouldBindJSON(&portfolio); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	database.DB.Create(&portfolio)
	c.JSON(http.StatusCreated, portfolio)
}

func UpdatePortfolio(c *gin.Context) {
	id := c.Param("id")
	var portfolio models.Portfolio
	if err := database.DB.First(&portfolio, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Portfolio not found"})
		return
	}
	if err := c.ShouldBindJSON(&portfolio); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	database.DB.Save(&portfolio)
	c.JSON(http.StatusOK, portfolio)
}

func DeletePortfolio(c *gin.Context) {
	id := c.Param("id")
	database.DB.Delete(&models.Portfolio{}, id)
	c.JSON(http.StatusOK, gin.H{"message": "Portfolio deleted"})
}

func AddAssetToPortfolio(c *gin.Context) {
	var pa models.PortfolioAsset
	if err := c.ShouldBindJSON(&pa); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Calculate total current weight
	var currentTotal float64
	database.DB.Model(&models.PortfolioAsset{}).Where("portfolio_id = ?", pa.PortfolioID).
		Where("asset_id != ? OR exchange_id != ?", pa.AssetID, pa.ExchangeID). // Exclude current if updating
		Select("sum(weight)").Row().Scan(&currentTotal)

	if currentTotal+pa.Weight > 100.001 { // Allow tiny margin for float
		c.JSON(http.StatusBadRequest, gin.H{"error": "La ponderación total no debe superar el 100%"})
		return
	}

	database.DB.Save(&pa)
	c.JSON(http.StatusOK, pa)
}

func RemoveAssetFromPortfolio(c *gin.Context) {
	pid := c.Param("pid")
	aid := c.Param("aid")
	eid := c.Param("eid")
	if err := database.DB.Where("portfolio_id = ? AND asset_id = ? AND exchange_id = ?", pid, aid, eid).Delete(&models.PortfolioAsset{}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to remove asset"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Asset removed from portfolio"})
}

func ClearAllData(c *gin.Context) {
	// Simple wipe: drop and recreate or just delete all
	database.DB.Exec("DELETE FROM operations")
	database.DB.Exec("DELETE FROM portfolio_assets")
	database.DB.Exec("DELETE FROM portfolios")
	database.DB.Exec("DELETE FROM assets")
	database.DB.Exec("DELETE FROM exchanges")
	database.DB.Exec("DELETE FROM contributions")
	c.JSON(http.StatusOK, gin.H{"message": "Todos los datos han sido borrados"})
}

// Operations
func GetOperations(c *gin.Context) {
	operations := make([]models.Operation, 0)
	database.DB.Preload("Asset").Preload("Exchange").Preload("Portfolio").Order("created_at desc").Find(&operations)
	c.JSON(http.StatusOK, operations)
}

func CreateOperation(c *gin.Context) {
	var op models.Operation
	if err := c.ShouldBindJSON(&op); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Verify asset+exchange is in portfolio
	var pa models.PortfolioAsset
	if err := database.DB.Where("portfolio_id = ? AND asset_id = ? AND exchange_id = ?", op.PortfolioID, op.AssetID, op.ExchangeID).First(&pa).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "El activo no está configurado en este exchange para el portafolio seleccionado"})
		return
	}

	database.DB.Create(&op)
	c.JSON(http.StatusCreated, op)
}
func DeleteOperation(c *gin.Context) {
	id := c.Param("id")
	database.DB.Delete(&models.Operation{}, id)
	c.JSON(http.StatusOK, gin.H{"message": "Operation deleted"})
}

// Contribution Calculator
func CalculateContribution(c *gin.Context) {
	var req struct {
		PortfolioID uint    `json:"portfolio_id"`
		Amount      float64 `json:"amount"` // USD
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var portfolio models.Portfolio
	if err := database.DB.Preload("Assets.Asset").Preload("Assets.Exchange").First(&portfolio, req.PortfolioID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Portfolio not found"})
		return
	}

	type Distribution struct {
		AssetID      uint    `json:"asset_id"`
		Symbol       string  `json:"symbol"`
		ExchangeID   uint    `json:"exchange_id"`
		ExchangeName string  `json:"exchange_name"`
		AmountUSD    float64 `json:"amount_usd"`
	}

	results := make([]Distribution, 0)
	for _, pa := range portfolio.Assets {
		results = append(results, Distribution{
			AssetID:      pa.AssetID,
			Symbol:       pa.Asset.Symbol,
			ExchangeID:   pa.ExchangeID,
			ExchangeName: pa.Exchange.Name,
			AmountUSD:    req.Amount * (pa.Weight / 100.0),
		})
	}

	c.JSON(http.StatusOK, results)
}

// Metrics
func GetMetrics(c *gin.Context) {
	portfolioID := c.Param("id")

	// Fetch ALL operations for this portfolio with full preloads
	operations := make([]models.Operation, 0)
	database.DB.Where("portfolio_id = ?", portfolioID).Preload("Asset").Preload("Exchange").Find(&operations)

	// Get Portfolio for Target Weights
	var portfolio models.Portfolio
	database.DB.Preload("Assets.Asset").Preload("Assets.Exchange").First(&portfolio, portfolioID)

	var totalInvested float64
	var totalMarketValue float64

	type AssetPerformance struct {
		AssetID      uint    `json:"asset_id"`
		Symbol       string  `json:"symbol"`
		Name         string  `json:"name"`
		Description  string  `json:"description"`
		Type         string  `json:"type"`
		Underlying   string  `json:"underlying"`
		ExchangeID   uint    `json:"exchange_id"`
		Exchange     string  `json:"exchange"`
		Quantity     float64 `json:"quantity"`
		Invested     float64 `json:"invested"`
		MarketValue  float64 `json:"market_value"`
		Profit       float64 `json:"profit"`
		TargetWeight float64 `json:"target_weight"`
		ActualWeight float64 `json:"actual_weight"`
		Difference   float64 `json:"difference"`
	}

	performance := make([]AssetPerformance, 0)

	// Group operations by (AssetID, ExchangeID) using a robust string key
	type posValue struct{ Quantity, Invested float64 }
	holdingMap := make(map[string]*posValue)

	for _, op := range operations {
		key := fmt.Sprintf("%d-%d", op.AssetID, op.ExchangeID)
		if holdingMap[key] == nil {
			holdingMap[key] = &posValue{}
		}
		if op.Type == "Buy" {
			holdingMap[key].Quantity += op.Quantity
			holdingMap[key].Invested += op.Quantity * op.Price
		} else {
			holdingMap[key].Quantity -= op.Quantity
			holdingMap[key].Invested -= op.Quantity * op.Price
		}
	}

	// Map AID to Asset for pricing (preloaded from operations)
	assetMap := make(map[uint]models.Asset)
	for _, op := range operations {
		assetMap[op.AssetID] = op.Asset
	}

	// Pre-fetch prices in parallel for all assets in the portfolio
	priceMap := make(map[uint]float64)
	var priceMu sync.Mutex
	var wg sync.WaitGroup

	// Get unique assets to avoid redundant calls
	uniqueAssets := make(map[uint]models.Asset)
	for _, pa := range portfolio.Assets {
		uniqueAssets[pa.AssetID] = pa.Asset
	}

	for aid, asset := range uniqueAssets {
		wg.Add(1)
		go func(id uint, a models.Asset) {
			defer wg.Done()
			p, _ := priceService.GetPrice(a)
			priceMu.Lock()
			priceMap[id] = p
			priceMu.Unlock()
		}(aid, asset)
	}
	wg.Wait()

	// Build performance list including ALL holdings (even if not in target composition)
	allAssetIDs := make(map[uint]bool)
	for _, pa := range portfolio.Assets {
		allAssetIDs[pa.AssetID] = true
	}
	for key := range holdingMap {
		aidStr := strings.Split(key, "-")[0]
		aid, _ := strconv.Atoi(aidStr)
		allAssetIDs[uint(aid)] = true
	}

	for aid := range allAssetIDs {
		var asset models.Asset
		database.DB.First(&asset, aid)

		var positions []models.PortfolioAsset
		database.DB.Where("portfolio_id = ? AND asset_id = ?", portfolioID, aid).Preload("Exchange").Find(&positions)

		// Helper to calculate Cost Basis for an asset in this portfolio+exchange
		calculateCostBasis := func(posAID, posEID uint, initialQty, initialPrice float64) (float64, float64) {
				qty := initialQty
				
				// Standardize Initial Investment by Ratio for Cedears
				r := 1.0
				if asset.Ratio > 0 { r = asset.Ratio }
				
				costBasis := (initialQty * initialPrice)
				if asset.Type == models.Cedear {
					costBasis = costBasis / r
				}
				
				// Sort operations by date to calculate weighted average cost correctly (simplified)
				var ops []models.Operation
				database.DB.Where("portfolio_id = ? AND asset_id = ? AND exchange_id = ?", portfolioID, posAID, posEID).Order("date asc").Find(&ops)
				
				for _, op := range ops {
					opCost := op.Quantity * op.Price
					if asset.Type == models.Cedear {
						opCost = opCost / r
					}

					if op.Type == "Buy" {
						qty += op.Quantity
						costBasis += opCost
					} else {
						// On sell, we reduce quantity but cost basis is reduced proportionally
						if qty > 0 {
							avgPrice := costBasis / qty
							costBasis -= op.Quantity * avgPrice
							qty -= op.Quantity
						} else {
							qty -= op.Quantity
						}
					}
				}
			if qty <= 0 { return 0, 0 }
			return qty, costBasis
		}

		if len(positions) > 0 {
			for _, pa := range positions {
				qty, cost := calculateCostBasis(pa.AssetID, pa.ExchangeID, pa.InitialQuantity, pa.InitialPrice)
				
				price := priceMap[pa.AssetID]
				marketValue := qty * price
				
				totalMarketValue += marketValue
				totalInvested += cost

				performance = append(performance, AssetPerformance{
					AssetID:      pa.AssetID,
					Symbol:       asset.Symbol,
					Name:         asset.Name,
					Description:  asset.Description,
					Type:         string(asset.Type),
					Underlying:   asset.Underlying,
					ExchangeID:   pa.ExchangeID,
					Exchange:     pa.Exchange.Name,
					Quantity:     qty / (func() float64 { if asset.Ratio > 0 { return asset.Ratio }; return 1 }()),
					Invested:     cost,
					MarketValue:  marketValue,
					Profit:       marketValue - cost,
					TargetWeight: pa.Weight,
					ActualWeight: 0,
					Difference:   0,
				})
			}
		} else {
			// Assets with operations but not in config
			// Group by exchange for these too
			exchangesInOps := make(map[uint]bool)
			for key := range holdingMap {
				parts := strings.Split(key, "-")
				hAid, _ := strconv.Atoi(parts[0])
				if uint(hAid) == aid {
					hEid, _ := strconv.Atoi(parts[1])
					exchangesInOps[uint(hEid)] = true
				}
			}

			for hEid := range exchangesInOps {
				qty, cost := calculateCostBasis(aid, hEid, 0, 0)
				if qty <= 0 && cost <= 0 { continue } // Skip closed positions not in config

				var exchange models.Exchange
				database.DB.First(&exchange, hEid)

				price := priceMap[aid]
				if price == 0 {
					price, _ = priceService.GetPrice(asset)
				}
				marketValue := qty * price

				totalMarketValue += marketValue
				totalInvested += cost

				performance = append(performance, AssetPerformance{
					AssetID:      aid,
					Symbol:       asset.Symbol,
					Name:         asset.Name,
					Type:         string(asset.Type),
					Underlying:   asset.Underlying,
					ExchangeID:   hEid,
					Exchange:     exchange.Name,
					Quantity:     qty / (func() float64 { if asset.Ratio > 0 { return asset.Ratio }; return 1 }()),
					Invested:     cost,
					MarketValue:  marketValue,
					Profit:       marketValue - cost,
					TargetWeight: 0,
					ActualWeight: 0,
					Difference:   0,
				})
			}
		}
	}

	// Calculate and assign actual weights
	for i := range performance {
		if totalMarketValue > 0 {
			performance[i].ActualWeight = (performance[i].MarketValue / totalMarketValue) * 100
			performance[i].Difference = performance[i].ActualWeight - performance[i].TargetWeight
		}
	}

	// Sort by Exchange then by Symbol
	sort.Slice(performance, func(i, j int) bool {
		if performance[i].Exchange != performance[j].Exchange {
			return performance[i].Exchange < performance[j].Exchange
		}
		return performance[i].Symbol < performance[j].Symbol
	})

	c.JSON(http.StatusOK, gin.H{
		"total_invested":     totalInvested,
		"total_market_value": totalMarketValue,
		"total_profit":       totalMarketValue - totalInvested,
		"assets":             performance,
	})
}

func GetAllMetrics(c *gin.Context) {
	var portfolios []models.Portfolio
	if err := database.DB.Preload("Assets.Asset").Preload("Assets.Exchange").Find(&portfolios).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch portfolios"})
		return
	}

	var globalMarketValue float64

	// Pre-fetch all prices across all portfolios
	priceMap := make(map[uint]float64)
	var priceMu sync.Mutex
	var wg sync.WaitGroup

	uniqueAssets := make(map[uint]models.Asset)
	for _, p := range portfolios {
		for _, pa := range p.Assets {
			uniqueAssets[pa.AssetID] = pa.Asset
		}
	}

	for aid, asset := range uniqueAssets {
		wg.Add(1)
		go func(id uint, a models.Asset) {
			defer wg.Done()
			p, _ := priceService.GetPrice(a)
			priceMu.Lock()
			priceMap[id] = p
			priceMu.Unlock()
		}(aid, asset)
	}
	wg.Wait()

	for _, p := range portfolios {
		// Fetch ALL operations for this portfolio
		var operations []models.Operation
		database.DB.Where("portfolio_id = ?", p.ID).Find(&operations)

		// Group operations by (AssetID, ExchangeID)
		holdingMap := make(map[string]float64)
		for _, op := range operations {
			key := fmt.Sprintf("%d-%d", op.AssetID, op.ExchangeID)
			if op.Type == "Buy" {
				holdingMap[key] += op.Quantity
			} else {
				holdingMap[key] -= op.Quantity
			}
		}

		// Calculate Market Value for this portfolio
		for _, pa := range p.Assets {
			key := fmt.Sprintf("%d-%d", pa.AssetID, pa.ExchangeID)
			qty := holdingMap[key]

			price := priceMap[pa.AssetID]
			globalMarketValue += (qty + pa.InitialQuantity) * price
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"total_market_value": globalMarketValue,
	})
}
func GetReportData(c *gin.Context) {
	portfolioID := c.Query("id")
	startStr := c.Query("start") // YYYY-MM-DD
	endStr := c.Query("end")     // YYYY-MM-DD

	if portfolioID == "" || startStr == "" || endStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id, start and end parameters are required"})
		return
	}

	startTime, err := time.Parse("2006-01-02", startStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid start date format"})
		return
	}
	endTime, err := time.Parse("2006-01-02", endStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid end date format"})
		return
	}

	// Always ensure start is at beginning of month for analysis
	startTime = time.Date(startTime.Year(), startTime.Month(), 1, 0, 0, 0, 0, time.UTC)

	// Get all operations for this portfolio
	var ops []models.Operation
	database.DB.Where("portfolio_id = ?", portfolioID).Preload("Asset").Find(&ops)

	// Get historical prices for each distinct asset in the portfolio
	assetSet := make(map[uint]models.Asset)
	for _, op := range ops {
		assetSet[op.AssetID] = op.Asset
	}

	historicalPrices := make(map[uint]map[string]float64)
	var hpMu sync.Mutex
	var wg sync.WaitGroup

	for aid, asset := range assetSet {
		wg.Add(1)
		go func(id uint, a models.Asset) {
			defer wg.Done()
			prices, err := priceService.GetHistoricalPrices(a, startTime.Unix(), endTime.AddDate(0, 1, 0).Unix())
			if err == nil {
				hpMu.Lock()
				historicalPrices[id] = prices
				hpMu.Unlock()
			}
		}(aid, asset)
	}
	wg.Wait()

	// Fetch Benchmark (SPY)
	benchmarkPrices := make(map[string]float64)
	spyAsset := models.Asset{Symbol: "SPY", Type: models.ETF}
	if prices, err := priceService.GetHistoricalPrices(spyAsset, startTime.Unix(), endTime.AddDate(0, 1, 0).Unix()); err == nil {
		benchmarkPrices = prices
	}

	// Calculate monthly evolution
	type MonthlyValue struct {
		Month     string  `json:"month"`
		Value     float64 `json:"value"`
		Invested  float64 `json:"invested"`
		Benchmark float64 `json:"benchmark,omitempty"`
	}
	evolution := make([]MonthlyValue, 0)

	// For each month in the range
	curr := startTime
	for !curr.After(endTime) {
		monthKey := curr.Format("2006-01")
		monthEnd := curr.AddDate(0, 1, -1) // Last day of month
		monthEnd = time.Date(monthEnd.Year(), monthEnd.Month(), monthEnd.Day(), 23, 59, 59, 0, time.UTC)

		totalValue := 0.0
		totalInvested := 0.0

		// Calculate holdings and invested at month end
		for aid, asset := range assetSet {
			qty := 0.0
			costBasis := 0.0
			r := 1.0
			if asset.Ratio > 0 { r = asset.Ratio }

			// Filter operations for this month
			for _, op := range ops {
				if op.AssetID == aid && !op.Date.After(monthEnd) {
					opCost := op.Quantity * op.Price
					if asset.Type == models.Cedear {
						opCost = opCost / r
					}

					if op.Type == "Buy" {
						qty += op.Quantity
						costBasis += opCost
					} else {
						if qty > 0 {
							avgPrice := costBasis / qty
							costBasis -= op.Quantity * avgPrice
							qty -= op.Quantity
						} else {
							qty -= op.Quantity
						}
					}
				}
			}

			if qty > 0 {
				price := 0.0
				if prices, ok := historicalPrices[aid]; ok {
					if p, found := prices[monthKey]; found {
						price = p
					} else {
						price, _ = priceService.GetPrice(asset)
					}
				} else {
					price, _ = priceService.GetPrice(asset)
				}
				totalValue += qty * price
				totalInvested += costBasis
			}
		}

		benchmarkVal := 0.0
		if bv, ok := benchmarkPrices[monthKey]; ok {
			benchmarkVal = bv
		}

		evolution = append(evolution, MonthlyValue{
			Month:     monthKey,
			Value:     totalValue,
			Invested:  totalInvested,
			Benchmark: benchmarkVal,
		})
		curr = curr.AddDate(0, 1, 0)
	}

	c.JSON(http.StatusOK, evolution)
}
