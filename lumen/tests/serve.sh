#!/bin/sh
# serveurs de test : site (8788) et fixtures avec CORS (8777)
(cd /tmp/site && python3 -m http.server 8788 >/dev/null 2>&1 &)
(cd /tmp/fx && python3 /tmp/cors.py >/dev/null 2>&1 &)
sleep 1
