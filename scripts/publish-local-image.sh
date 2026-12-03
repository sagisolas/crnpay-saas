#!/bin/bash
set -euo pipefail

cd crnpay-saas

IMAGE="localhost:5050/crnpay-saas:latest"

NODE_AUTH_TOKEN=$(gh auth token) docker build \
  --secret id=npm_token,env=NODE_AUTH_TOKEN -t "$IMAGE" .
# k3d image import $IMAGE -c crnpay
docker push $IMAGE