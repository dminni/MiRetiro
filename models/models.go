package models

import (
	"time"

	"gorm.io/gorm"
)

type AssetType string

const (
	ETF    AssetType = "ETF"
	Stock  AssetType = "Accion"
	Crypto AssetType = "Crypto"
	Cedear AssetType = "Cedear"
)

type Exchange struct {
	gorm.Model
	Name         string `gorm:"uniqueIndex" json:"name"`
	Observations string `json:"observations"`
}

type Asset struct {
	gorm.Model
	Symbol      string    `gorm:"uniqueIndex" json:"symbol"`
	Name        string    `json:"name"`
	Type        AssetType `json:"type"`
	Underlying  string    `json:"underlying"`
	Description string    `json:"description"`
	Ratio       float64   `json:"ratio"`
}

type Portfolio struct {
	gorm.Model
	Name   string           `gorm:"uniqueIndex" json:"name"`
	Assets []PortfolioAsset `json:"assets"`
}

type PortfolioAsset struct {
	PortfolioID     uint     `gorm:"primaryKey" json:"portfolio_id"`
	AssetID         uint     `gorm:"primaryKey" json:"asset_id"`
	Asset           Asset    `json:"asset"`
	ExchangeID      uint     `gorm:"primaryKey" json:"exchange_id"`
	Exchange        Exchange `json:"exchange"`
	Weight          float64  `json:"weight"` // Percentage
	InitialQuantity float64  `json:"initial_quantity"`
	InitialPrice    float64  `json:"initial_price"`
}

type Operation struct {
	gorm.Model
	PortfolioID uint      `json:"portfolio_id"`
	Portfolio   Portfolio `json:"-"`
	AssetID     uint      `json:"asset_id"`
	Asset       Asset     `json:"asset"`
	ExchangeID  uint      `json:"exchange_id"`
	Exchange    Exchange  `json:"exchange"`
	Type        string    `json:"type"` // "Buy" or "Sell"
	Quantity    float64   `json:"quantity"`
	Price       float64   `json:"price"`
	Date        time.Time `json:"date"`
}

type Contribution struct {
	gorm.Model
	PortfolioID uint      `json:"portfolio_id"`
	Amount      float64   `json:"amount"` // Total amount in USD
	Date        time.Time `json:"date"`
}
