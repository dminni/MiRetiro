package main

import (
	"miretiro/database"
	"miretiro/handlers"

	"github.com/gin-gonic/gin"
)

func main() {
	// Initialize Database
	database.InitDB()

	// Initialize Router
	r := gin.Default()

	// Static files for frontend
	r.Static("/static", "./static")
	r.StaticFile("/", "./static/index.html")

	// API Routes
	api := r.Group("/api")
	{
		api.GET("/exchanges", handlers.GetExchanges)
		api.POST("/exchanges", handlers.CreateExchange)
		api.PUT("/exchanges/:id", handlers.UpdateExchange)
		api.DELETE("/exchanges/:id", handlers.DeleteExchange)

		api.GET("/assets", handlers.GetAssets)
		api.POST("/assets", handlers.CreateAsset)
		api.PUT("/assets/:id", handlers.UpdateAsset)
		api.DELETE("/assets/:id", handlers.DeleteAsset)

		api.GET("/portfolios", handlers.GetPortfolios)
		api.POST("/portfolios", handlers.CreatePortfolio)
		api.PUT("/portfolios/:id", handlers.UpdatePortfolio)
		api.DELETE("/portfolios/:id", handlers.DeletePortfolio)
		api.POST("/portfolio-assets", handlers.AddAssetToPortfolio)
		api.DELETE("/portfolio-assets/:pid/:aid/:eid", handlers.RemoveAssetFromPortfolio)

		api.GET("/operations", handlers.GetOperations)
		api.POST("/operations", handlers.CreateOperation)
		api.DELETE("/operations/:id", handlers.DeleteOperation)

		api.POST("/calculate-contribution", handlers.CalculateContribution)
		api.GET("/report-data", handlers.GetReportData)
		api.GET("/metrics-global", handlers.GetAllMetrics)
		api.GET("/metrics/:id", handlers.GetMetrics)
		api.POST("/wipe", handlers.ClearAllData)
	}

	// Start server
	r.Run(":8081")
}
