set -euo pipefail
app=com.vornway.trimo
xcrun simctl list devices available
for target in iphone ipad; do
  pattern='iPhone (17|16|15) Pro Max'
  if [ "$target" = ipad ]; then pattern='iPad Pro 13-inch'; fi
  id=$(xcrun simctl list devices available -j | jq -r --arg pattern "$pattern" '[.devices[][] | select(.name | test($pattern))][0].udid')
  xcrun simctl boot "$id" || true
  xcrun simctl bootstatus "$id" -b
  xcrun simctl install "$id" "$RUNNER_TEMP/Trimo.app"
  xcrun simctl status_bar "$id" override --time '9:41' --batteryState charged --batteryLevel 100 || true
  docs="$(xcrun simctl get_app_container "$id" "$app" data)/Documents"
  mkdir -p "$docs/projects"
  cp -R store-fixtures/media "$docs/"
  printf dark > "$docs/theme.txt"
  for lang in en es; do
    mkdir -p "screens/$target/$lang"
    printf '%s' "$lang" > "$docs/language.txt"
    for scene in hero captions cut text filters pip; do
      for ext in json session; do
        sed "s|/data/user/0/com.vornway.trimo2/files|$docs|g" "store-fixtures/$lang/aso-$scene.$ext" > "$docs/projects/aso-$scene.$ext"
      done
      printf 'aso-%s' "$scene" > "$docs/editing.txt"
      xcrun simctl launch "$id" "$app"
      sleep 10
      xcrun simctl io "$id" screenshot "screens/$target/$lang/$scene.png"
      xcrun simctl terminate "$id" "$app"
    done
  done
  xcrun simctl shutdown "$id"
done
