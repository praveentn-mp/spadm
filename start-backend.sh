#!/bin/bash
# SPADM Backend Startup Script
# Activates virtual environment and starts FastAPI server

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT=${1:-7776}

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
echo -e "${BLUE}  SPADM Backend - Scenario Planning & Decision Making${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

# Create virtual environment if it doesn't exist
if [ ! -d ".venv" ]; then
    echo -e "${YELLOW}Creating virtual environment...${NC}"
    python3 -m venv .venv
fi

# Activate virtual environment
echo -e "${GREEN}Activating virtual environment...${NC}"
source .venv/bin/activate

# Install dependencies
echo -e "${GREEN}Installing dependencies...${NC}"
pip install -r backend/requirements.txt --quiet

# Load environment variables
if [ -f ".env" ]; then
    export $(grep -v '^#' .env | xargs)
fi

BACKEND_PORT=${BACKEND_PORT:-7776}

echo ""
echo -e "${GREEN}Starting FastAPI server on port ${BACKEND_PORT}...${NC}"
echo -e "${BLUE}API docs available at: http://localhost:${BACKEND_PORT}/docs${NC}"
echo ""

# Run FastAPI with uvicorn
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port "$BACKEND_PORT" --reload
