#!/bin/sh
# Run before every publish:  sh tools/check_all.sh   (syntax of every game script + all Joy-Con tests, left AND right hand)
cd "$(dirname "$0")/.." || exit 1
fail=0
for f in js/*.js; do node --check "$f" || { echo "SYNTAX FAIL $f"; fail=1; }; done
for t in tools/test_joycon.js tools/test_gyrofit.js tools/test_swing_dir.js; do node "$t" > /tmp/rb_test.log 2>&1 || { echo "TEST FAIL $t"; grep FAIL /tmp/rb_test.log; fail=1; }; done
[ $fail -eq 0 ] && echo "ALL CHECKS PASSED" || echo "CHECKS FAILED"
exit $fail
