# Documentación Técnica y Funcional: MiRetiro

## 1. Introducción
**MiRetiro** es una plataforma integral de gestión de portafolios financieros diseñada para inversores que buscan control total sobre su patrimonio, con un enfoque especial en la interoperabilidad de activos (Crypto, Acciones, Cedears, ETFs) y la visualización de métricas avanzadas de rendimiento y riesgo.

## 2. Arquitectura del Sistema

### Backend (Go / Gin)
- **Lenguaje**: Go 1.21+
- **Framework Web**: Gin Gonic (Rápido, robusto y eficiente).
- **ORM**: GORM para la interacción con la base de datos.
- **Base de Datos**: SQLite (Embebida, facilitando la portabilidad y backups sencillos).
- **Servicios Externos**: 
  - **Yahoo Finance API**: Obtención de precios históricos y en tiempo real para activos globales.
  - **Binance API**: Precios en tiempo real para criptoactivos.
  - **DolarAPI**: Cotización actualizada del dólar (BNA) para conversiones ARS/USD.

### Frontend (Javascript / Vanilla)
- **Arquitectura**: Single Page Application (SPA) sin frameworks pesados para maximizar la velocidad de carga.
- **Gráficos**: Chart.js para visualización de evolución y composición.
- **Estética**: CSS3 Puro con variables dinámicas, tipografía 'Outfit' y diseño responsivo premium.

## 3. Funcionalidades Principales

### A. Gestión de Activos Multidivisa
El sistema permite registrar activos de diversos tipos:
- **Crypto**: Conexión con precios de Binance.
- **Acciones y ETFs**: Datos de Yahoo Finance.
- **Cedears**: Implementación de lógica de **Ratio de Conversión**. El sistema permite ingresar una tenencia nominal (ej: 78 Cedears) y la convierte automáticamente a unidades de la acción subyacente (ej: 1.56 acciones) para una valuación correcta en dólares.

### B. Dashboard Inteligente
- **Métricas en Tiempo Real**: Inversión total, valor de mercado y ganancia neta.
- **Valuación Cost Basis**: Cálculo de beneficio basado en el **Precio Promedio Ponderado**, ajustando la base de costo ante ventas parciales.
- **Gráfico de Composición**: Desglose visual por símbolo para evitar colapsos de activos similares.

### C. Herramientas de Análisis
- **What-If Simulation**: Simulador de escenarios donde el usuario puede ajustar el precio de sus activos mediante sliders para ver el impacto inmediato en su patrimonio total.
- **Aportación Versátil**: Calculadora que sugiere dónde invertir nuevos fondos para mantener el equilibrio deseado del portafolio.
- **Análisis de Riesgo**: Cálculo de exposición por tipo de activo.

### D. Exportación de Datos
- Generación de reportes detallados del portafolio.
- Exportación dinámica de operaciones para auditoría personal.

## 4. Metodología de Valuación (Cálculo Crítico)

El sistema aplica la siguiente fórmula para activos con ratio (Cedears):
- **Tenencia Equivalente** = `Cantidad Nominal / Ratio`
- **Market Value** = `Tenencia Equivalente * Precio Acción Subyacente (USD)`
- **Inversión (Cost Basis)** = `(Cantidad Nominal * Precio Compra USD) / Ratio`

Para la conversión ARS/USD en operaciones:
- `Precio USD = Precio ARS / Cotización Venta BNA`

## 5. Instalación y Ejecución

1. Asegurarse de tener Go instalado.
2. Ejecutar `go run main.go`.
3. Acceder a `http://localhost:8081`.

---
*Documento generado por Antigravity AI Core.*
