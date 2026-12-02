#!/bin/bash
set -euo pipefail

IMAGE="crnpay-control-plane:dev"

# cd "$(dirname "$0")/.."
NODE_AUTH_TOKEN=$(gh auth token) docker build \
  --secret id=npm_token,env=NODE_AUTH_TOKEN -t "$IMAGE" .
k3d image import $IMAGE -c crnpay
