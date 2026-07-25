if [[ -z "${DISPLAY:-}" && "$(tty)" == "/dev/tty1" ]]; then
  /usr/bin/printf '\033[?25l'
  exec /usr/bin/startx -- :0 vt1 -keeptty -nolisten tcp > >(/usr/bin/systemd-cat -t ha-kiosk-startx) 2>&1
fi
