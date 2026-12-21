#!/bin/sh
# Run from anywhere inside a clone. This replaces the derived data and notebook outputs.
set -eu
cd "$(dirname "$0")/.."
export PYTHONPATH="src:."
export MPLBACKEND=Agg
python -m pytest -q
for study in two_body integrator_comparison convergence performance solar_system three_body star_cluster poisson figures animations
do
    echo "Running $study"
    python -m "experiments.$study"
done
python scripts/execute_notebooks.py
