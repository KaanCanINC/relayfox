#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
exec xvfb-run -a -s "-screen 0 1920x1200x24" sh -c 'export TEST_DISPLAY="$DISPLAY"; exec python -u browser.py'
