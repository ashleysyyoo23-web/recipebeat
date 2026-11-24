#!/bin/bash
cd "$(dirname "$0")"
(sleep 1; open -a "Google Chrome" "http://localhost:8765/index.html" || open "http://localhost:8765/index.html") &
python3 -m http.server 8765
