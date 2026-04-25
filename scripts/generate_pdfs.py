from fpdf import FPDF
import os

class PDF(FPDF):
    def header(self):
        self.set_font('Arial', 'B', 15)
        self.cell(0, 10, 'MiRetiro - Documentación Oficial', 0, 1, 'C')
        self.ln(5)

    def footer(self):
        self.set_y(-15)
        self.set_font('Arial', 'I', 8)
        self.cell(0, 10, f'Página {self.page_no()}', 0, 0, 'C')

def create_pdf(filename, title, content):
    pdf = PDF()
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=15)
    
    # Title
    pdf.set_font('Arial', 'B', 20)
    pdf.set_text_color(99, 102, 241) # Primary color
    pdf.cell(0, 20, title, 0, 1, 'L')
    pdf.set_text_color(0, 0, 0)
    
    pdf.ln(5)
    
    # Content
    pdf.set_font('Arial', '', 11)
    for line in content.split('\n'):
        if line.startswith('# '):
            pdf.ln(5)
            pdf.set_font('Arial', 'B', 16)
            pdf.cell(0, 10, line[2:], 0, 1, 'L')
            pdf.set_font('Arial', '', 11)
        elif line.startswith('## '):
            pdf.ln(3)
            pdf.set_font('Arial', 'B', 14)
            pdf.cell(0, 10, line[3:], 0, 1, 'L')
            pdf.set_font('Arial', '', 11)
        elif line.startswith('### '):
            pdf.ln(2)
            pdf.set_font('Arial', 'B', 12)
            pdf.cell(0, 10, line[4:], 0, 1, 'L')
            pdf.set_font('Arial', '', 11)
        elif line.startswith('- '):
            pdf.multi_cell(0, 7, f'  * {line[2:]}')
        else:
            pdf.multi_cell(0, 7, line)
            
    if not os.path.exists('docs'):
        os.makedirs('docs')
        
    pdf.output(f'docs/{filename}.pdf')

# Technical Content
tech_content = """
Introducción
MiRetiro es una plataforma integral de gestión de portafolios financieros diseñada para inversores que buscan control total sobre su patrimonio.

Arquitectura del Sistema
Backend (Go / Gin)
- Lenguaje: Go 1.21+
- Framework Web: Gin Gonic
- ORM: GORM
- Base de Datos: SQLite
- Servicios Externos: Yahoo Finance API, Binance API, DolarAPI

Frontend (Javascript / Vanilla)
- Arquitectura: Single Page Application (SPA)
- Gráficos: Chart.js
- Estética: CSS3 Puro con variables dinámicas

Funcionalidades Principales
A. Gestión de Activos Multidivisa
El sistema permite registrar activos de diversos tipos: Crypto, Acciones, ETFs y Cedears.
B. Dashboard Inteligente
Métricas en Tiempo Real: Inversión total, valor de mercado y ganancia neta.
C. Herramientas de Análisis
What-If Simulation: Simulador de escenarios dinámico.
Aportación Versátil: Calculadora de rebalanceo.

Metodología de Valuación
El sistema aplica fórmulas estándar para activos con ratio y conversiones ARS/USD automáticas.
"""

# Marketing Content
mkt_content = """
MiRetiro: El Dashboard Definitivo para el Inversor Profesional

¿Qué es MiRetiro?
MiRetiro es un centro de comando financiero diseñado para quienes exigen precisión y estética.

Ventajas Competitivas
1. El Fin de la Confusión USD/ARS
Ingresa tus compras en pesos y MiRetiro las dolariza automáticamente al tipo de cambio real del momento.
2. Simulación de Escenarios What-If
Mueve los precios de tus activos con sliders y ve el impacto exacto en tu patrimonio total.
3. Inteligencia de Portafolio (Rebalanceo)
Nuestra herramienta de Aportación Versátil analiza tu portafolio ideal y te dice dónde invertir.
4. Estética de Clase Mundial
Diseño moderno con Dark Mode, tipografías premium y experiencia de usuario fluida.
5. Privacidad y Soberanía de Datos
Tus datos son tuyos. MiRetiro se ejecuta de forma local en tu máquina.

¿Por qué elegir MiRetiro?
Lleva tu gestión patrimonial al siglo XXI y toma decisiones basadas en datos reales.
"""

create_pdf('TECHNICAL_FUNCTIONAL', 'Documentación Técnica y Funcional', tech_content)
create_pdf('MARKETING_PRESENTATION', 'Propuesta Comercial MiRetiro', mkt_content)
print("PDFs generated successfully in docs/")
