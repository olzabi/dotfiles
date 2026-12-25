#!/bin/sh
# Chromium reads GTK's light/dark before GTK has switched and stays one switch behind (toolbar, new tab, and the
# prefers-color-scheme websites see). A gtk-theme change makes it read again: change it once the switch has settled,
# then put it back. The in-between name must be neutral: Adwaita-dark leaves the URL bar dark.
pgrep -x chromium >/dev/null || exit 0
flock "${XDG_RUNTIME_DIR:-/tmp}/darkvoid-chromium.lock" sh -c '
  k="org.gnome.desktop.interface gtk-theme"
  t=$(gsettings get $k | tr -d "\047")
  sleep 1; gsettings set $k Default; sleep 0.3; gsettings set $k "$t"' </dev/null >/dev/null 2>&1 &
