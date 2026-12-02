#/bin/bash
set -e

for chart in helm-charts/*; do
    helm dependency update "$chart" &&
    helm dependency build "$chart" &&
    helm package "$chart" --version "0.1.0-dev" -d dist/ &&
    helm push "dist/$(basename $chart)-0.1.0-dev.tgz" "oci://localhost:5050/charts" --plain-http
done
