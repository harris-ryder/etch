#!/bin/bash
# LOCAL TOOL: only works on the original setup. A Nothing phone (model A024)
# on adb, with its camera app open and pointed at the toy. The tap positions
# below are that phone's preview and shutter buttons; on any other phone or
# camera, write your own equivalent. See ../agent-calibration.md.
#
# Takes a photo with the phone's camera app and pulls it to $PHOTO_DIR.
# Usage: shoot.sh <name>
set -e
D="${PHOTO_DIR:-.}"
if adb shell dumpsys window | grep -q "CameraIdleActivity"; then adb shell input tap 632 1200; sleep 2.5; fi
before=$(adb shell 'ls -t /sdcard/DCIM/Camera | head -1' | tr -d '\r')
adb shell input tap 630 2360; sleep 3
after=$(adb shell 'ls -t /sdcard/DCIM/Camera | head -1' | tr -d '\r')
[ "$before" != "$after" ] || { echo "no new photo"; exit 1; }
adb pull "/sdcard/DCIM/Camera/$after" "$D/$1.jpg" >/dev/null
sips -Z 1000 "$D/$1.jpg" --out "$D/$1_s.jpg" >/dev/null
echo "$after -> $D/$1.jpg"
