#!/bin/bash
# SPADM Frontend Startup Script
# Installs dependencies and starts React development server

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/frontend"

PORT=${1:-7777}

# Kill any processes on port $PORT
# PIDS=$(lsof -ti :$PORT)
# if [ -n "$PIDS" ]; then
#   echo "Killing processes on port $PORT: $PIDS"
#   kill -9 $PIDS
# fi

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}  SPADM Frontend - Scenario Planning & Decision Making${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}Installing npm dependencies...${NC}"
    npm install
fi

FRONTEND_PORT=${FRONTEND_PORT:-7777}

echo ""
echo -e "${GREEN}Starting React dev server on port ${FRONTEND_PORT}...${NC}"
echo -e "${BLUE}App available at: http://localhost:${FRONTEND_PORT}${NC}"
echo ""

# Start Vite dev server
npx vite --port "$FRONTEND_PORT" --host
