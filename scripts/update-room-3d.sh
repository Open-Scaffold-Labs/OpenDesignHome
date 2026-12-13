#!/usr/bin/env bash
set -euo pipefail

# Regenerate the vendored @openscaffold/room-3d tarball from a pinned RoomStudio commit.
# Usage:
#   ./scripts/update-room-3d.sh <commit-sha> [repo-url]
#
# Example:
#   ./scripts/update-room-3d.sh 872e19cfe8ee4b71ecad1c0901ac876952aa2ae7

COMMIT_SHA="${1:-872e19cfe8ee4b71ecad1c0901ac876952aa2ae7}"
REPO_URL="${2:-git@github.com:Open-Scaffold-Labs/RoomStudio.git}"
SHORT_SHA="${COMMIT_SHA:0:8}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
VENDOR_DIR="${REPO_ROOT}/vendor"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

echo "Cloning ${REPO_URL} into ${TMP_DIR}..."
git clone --filter=blob:none --no-checkout "${REPO_URL}" "${TMP_DIR}/RoomStudio"
git -C "${TMP_DIR}/RoomStudio" checkout "${COMMIT_SHA}"

PKG_DIR="${TMP_DIR}/RoomStudio/packages/room-3d"
PKG_VERSION="$(node -p "require('${PKG_DIR}/package.json').version")"
OUT_NAME="openscaffold-room-3d-${PKG_VERSION}-${SHORT_SHA}.tgz"

echo "Packing @openscaffold/room-3d@${PKG_VERSION} (${COMMIT_SHA})..."
mkdir -p "${VENDOR_DIR}"
PACKED_FILE="$(cd "${PKG_DIR}" && npm pack --silent)"
mv "${PKG_DIR}/${PACKED_FILE}" "${VENDOR_DIR}/${OUT_NAME}"

SHA256="$(sha256sum "${VENDOR_DIR}/${OUT_NAME}" | awk '{print $1}')"
echo ""
echo "Packed: vendor/${OUT_NAME}"
echo "Commit: ${COMMIT_SHA}"
echo "SHA256: ${SHA256}"
echo ""
echo "Next steps:"
echo "  1. Update client/package.json dependency to: file:../vendor/${OUT_NAME}"
echo "  2. Run: cd client && npm install"
echo "  3. Update docs/room-3d.md with the new commit SHA and SHA256."
echo "  4. Run: npm test && (cd client && npm run build)"
