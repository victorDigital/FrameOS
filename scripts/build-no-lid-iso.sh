#!/usr/bin/env bash

set -euo pipefail

source_iso=${1:-/Users/vidigi/Downloads/ubuntu-24.04.4-live-server-amd64.iso}
output_iso=${2:-dist/ubuntu-24.04.4-live-server-amd64-pictureframe-no-sleep.iso}
expected_sha256=e907d92eeec9df64163a7e454cbc8d7755e8ddc7ed42f99dbc80c40f1a138433
project_dir=$(cd "$(dirname "$0")/.." && pwd)
build_dir=$(mktemp -d /tmp/pictureframe-iso-build.XXXXXX)

cleanup() {
	rm -rf "$build_dir"
}

trap cleanup EXIT

for command_name in xorriso unsquashfs mksquashfs shasum md5 awk; do
	command -v "$command_name" >/dev/null
done

actual_sha256=$(shasum -a 256 "$source_iso" | awk '{print $1}')
if [[ "$actual_sha256" != "$expected_sha256" ]]; then
	echo "Source ISO checksum mismatch" >&2
	exit 1
fi

mkdir -p "$(dirname "$output_iso")"
mkdir -p "$build_dir/empty-root"

xorriso -osirrox on -indev "$source_iso" \
	-extract /casper/ubuntu-server-minimal.squashfs "$build_dir/base.squashfs" \
	-extract /casper/SHA256SUMS "$build_dir/casper-SHA256SUMS" \
	-extract /md5sum.txt "$build_dir/md5sum.txt" >/dev/null

unsquashfs -pf "$build_dir/base.pseudo" "$build_dir/base.squashfs" >/dev/null

{
	echo "etc/systemd/logind.conf.d d 0755 0 0"
	echo "etc/systemd/logind.conf.d/10-pictureframe-no-sleep.conf f 0644 0 0 sed -n 1,999p $project_dir/config/10-pictureframe-no-sleep.conf"
	for target_name in sleep.target suspend.target hibernate.target hybrid-sleep.target suspend-then-hibernate.target; do
		echo "etc/systemd/system/$target_name s 0777 0 0 /dev/null"
	done
} > "$build_dir/patch.pseudo"

mksquashfs "$build_dir/empty-root" "$build_dir/ubuntu-server-minimal.squashfs" \
	-noappend \
	-comp xz \
	-b 131072 \
	-no-tailends \
	-root-uid 0 \
	-root-gid 0 \
	-root-mode 0755 \
	-pf "$build_dir/base.pseudo" \
	-pf "$build_dir/patch.pseudo" \
	-pseudo-override \
	-xattrs-exclude '^com\.apple\.' >/dev/null

base_sha256=$(shasum -a 256 "$build_dir/ubuntu-server-minimal.squashfs" | awk '{print $1}')
awk -v checksum="$base_sha256" '
	$2 == "*ubuntu-server-minimal.squashfs" { $1 = checksum }
	{ print }
' "$build_dir/casper-SHA256SUMS" > "$build_dir/casper-SHA256SUMS.updated"

base_md5=$(md5 -q "$build_dir/ubuntu-server-minimal.squashfs")
grub_md5=$(md5 -q "$project_dir/config/grub-no-sleep.cfg")
casper_sha_md5=$(md5 -q "$build_dir/casper-SHA256SUMS.updated")
awk \
	-v base_md5="$base_md5" \
	-v grub_md5="$grub_md5" \
	-v casper_sha_md5="$casper_sha_md5" '
	$2 == "./casper/SHA256SUMS.gpg" { next }
	$2 == "./casper/ubuntu-server-minimal.squashfs" { $1 = base_md5 }
	$2 == "./boot/grub/grub.cfg" { $1 = grub_md5 }
	$2 == "./casper/SHA256SUMS" { $1 = casper_sha_md5 }
	{ print }
' "$build_dir/md5sum.txt" > "$build_dir/md5sum.updated"

output_absolute=$(cd "$(dirname "$output_iso")" && pwd)/$(basename "$output_iso")
output_temporary="$output_absolute.partial"
rm -f "$output_temporary"

xorriso -indev "$source_iso" -outdev "$output_temporary" \
	-boot_image any replay \
	-map "$project_dir/config/grub-no-sleep.cfg" /boot/grub/grub.cfg \
	-map "$build_dir/ubuntu-server-minimal.squashfs" /casper/ubuntu-server-minimal.squashfs \
	-map "$build_dir/casper-SHA256SUMS.updated" /casper/SHA256SUMS \
	-rm /casper/SHA256SUMS.gpg -- \
	-map "$build_dir/md5sum.updated" /md5sum.txt \
	-commit >/dev/null

mv "$output_temporary" "$output_absolute"
shasum -a 256 "$output_absolute" > "$output_absolute.sha256"
echo "$output_absolute"
