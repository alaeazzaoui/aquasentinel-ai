# Déploiement AquaSentinel sur le Kubernetes de Docker Desktop.
#   powershell -ExecutionPolicy Bypass -File k8s/deploy.ps1            # build + déploiement
#   powershell -ExecutionPolicy Bypass -File k8s/deploy.ps1 -SkipBuild
#   powershell -ExecutionPolicy Bypass -File k8s/deploy.ps1 -Delete    # tout supprimer
# Prérequis : contexte kubectl docker-desktop, fichier .env, paquet models/serving (dvc repro export).
param([switch]$SkipBuild, [switch]$Delete)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$ns = "aquasentinel"

if ((kubectl config current-context) -ne "docker-desktop") {
    throw "Contexte kubectl attendu : docker-desktop (kubectl config use-context docker-desktop)"
}

if ($Delete) {
    kubectl delete namespace $ns --ignore-not-found
    exit 0
}

if (-not (Test-Path "models/serving/model.joblib")) {
    throw "models/serving absent : lancer 'dvc repro export' (ou 'dvc pull')"
}

if (-not $SkipBuild) {
    docker build -f docker/python.Dockerfile -t aquasentinel/python:latest .
    if ($LASTEXITCODE) { throw "build image python" }
    # le navigateur joint l'API via le NodePort 30800
    docker build --build-arg VITE_API_URL=http://localhost:30800 -t aquasentinel/web:k8s web
    if ($LASTEXITCODE) { throw "build image web" }
}

# Secret à partir de .env (jamais commité)
$envVars = @{}
Get-Content ".env" | Where-Object { $_ -match "^\s*[A-Z_]+=" } | ForEach-Object {
    $k, $v = $_ -split "=", 2
    $envVars[$k.Trim()] = $v.Trim()
}
kubectl create namespace $ns --dry-run=client -o yaml | kubectl apply -f -
$keys = "POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB", "MQTT_USER", "MQTT_PASSWORD"
$literals = $keys | ForEach-Object { "--from-literal=$_=$($envVars[$_])" }
kubectl -n $ns create secret generic aqs-secrets @literals --dry-run=client -o yaml | kubectl apply -f -

# ConfigMaps générées depuis les fichiers de infra/ (une seule source de vérité avec docker compose)
kubectl -n $ns create configmap aqs-postgres-init --from-file=01-init.sql=infra/postgres/init.sql --dry-run=client -o yaml | kubectl apply -f -
kubectl -n $ns create configmap aqs-mosquitto-config --from-file=infra/mosquitto/mosquitto.conf --from-file=infra/mosquitto/acl --from-file=infra/mosquitto/entrypoint.sh --dry-run=client -o yaml | kubectl apply -f -

kubectl apply -k k8s
# nouvelle image locale même tag : forcer le redéploiement des pods applicatifs
if (-not $SkipBuild) {
    kubectl -n $ns rollout restart deployment api bridge consumer simulator web
}
kubectl -n $ns rollout status statefulset/postgres --timeout=180s
kubectl -n $ns rollout status statefulset/kafka --timeout=240s
kubectl -n $ns rollout status deployment/api --timeout=240s
kubectl -n $ns get pods,svc
Write-Host ""
Write-Host "API       : http://localhost:30800/docs"
Write-Host "Dashboard : http://localhost:30080"
