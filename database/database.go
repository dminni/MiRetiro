package database

import (
	"log"
	"miretiro/models"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

var DB *gorm.DB

func InitDB() {
	var err error
	DB, err = gorm.Open(sqlite.Open("miretiro.db"), &gorm.Config{})
	if err != nil {
		log.Fatal("Failed to connect to database:", err)
	}

	// Auto Migration
	err = DB.AutoMigrate(
		&models.Exchange{},
		&models.Asset{},
		&models.Portfolio{},
		&models.PortfolioAsset{},
		&models.Operation{},
		&models.Contribution{},
	)
	if err != nil {
		log.Fatal("Failed to migrate database:", err)
	}
}
