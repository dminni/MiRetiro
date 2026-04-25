#!/bin/bash

# Configuración
APP_NAME="MiRetiro"
DIST_DIR="dist"

echo "🚀 Iniciando proceso de build para $APP_NAME..."

# Limpiar compilaciones anteriores
rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR/linux"
mkdir -p "$DIST_DIR/windows"

# Función para empaquetar archivos necesarios
pack_assets() {
    local target_dir=$1
    echo "📦 Copiando recursos estáticos y base de datos a $target_dir..."
    
    # Copiar archivos estáticos (HTML, CSS, JS)
    if [ -d "static" ]; then
        cp -r static "$target_dir/"
    else
        echo "⚠️  Advertencia: Directorio 'static' no encontrado."
    fi
    
    # Copiar base de datos actual para mantener los datos
    if [ -f "miretiro.db" ]; then
        cp miretiro.db "$target_dir/"
        echo "🗄️  Base de datos 'miretiro.db' incluida."
    else
        echo "ℹ️  No se encontró 'miretiro.db', el sistema creará una nueva al iniciar."
    fi
}

# Compilación para Linux
echo "🐧 Compilando para Linux (amd64)..."
if GOOS=linux GOARCH=amd64 go build -o "$DIST_DIR/linux/$APP_NAME"; then
    pack_assets "$DIST_DIR/linux"
    echo "✔️  Linux build listo."
else
    echo "❌ Error al compilar para Linux."
fi

echo "-----------------------------------"

# Compilación para Windows
echo "🪟 Compilando para Windows (amd64)..."
if GOOS=windows GOARCH=amd64 go build -o "$DIST_DIR/windows/$APP_NAME.exe"; then
    pack_assets "$DIST_DIR/windows"
    echo "✔️  Windows build listo."
else
    echo "❌ Error al compilar para Windows."
fi

echo "==================================="
echo "✅ Proceso completado con éxito."
echo "📂 Los paquetes listos para distribuir están en: $DIST_DIR"
echo "💡 Recuerda que para ejecutar la app en otro sistema, debes copiar toda la carpeta (no solo el ejecutable)."
