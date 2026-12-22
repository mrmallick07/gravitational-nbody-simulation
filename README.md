# Gravitational N-Body Dynamics: A Computational Study of Orbital Evolution, Numerical Stability and Chaos

How accurately can an integrator predict a body's position after 1,000 orbits? In this circular binary, **Leapfrog kept the peak relative energy error below 1.45 × 10⁻⁶ while accumulating a phase lag of 5.04 radians**. This study compares four numerical methods against analytical orbits and follows the consequences for planets, triples and star clusters.

[![Tests](https://github.com/mrmallick07/gravitational-nbody-simulation/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/mrmallick07/gravitational-nbody-simulation/actions/workflows/tests.yml)
![Python 3.11 or later](https://img.shields.io/badge/Python-3.11%2B-275D85)
![NumPy and SciPy](https://img.shields.io/badge/NumPy-SciPy-245B78)
![Optional Numba acceleration](https://img.shields.io/badge/Numba-optional-147568)
[![MIT code license](https://img.shields.io/badge/code-MIT-475966)](LICENSE)

## [Launch Orbit Lab — Interactive 3D Simulator](https://mrmallick07.github.io/gravitational-nbody-simulation/)

[![Orbit Lab with two stars orbiting their barycentre, WebGL controls and orbital trails](assets/orbit-lab-3d.jpg)](https://mrmallick07.github.io/gravitational-nbody-simulation/)

Choose a simulation, drag to orbit the scene and click a body to inspect it. Try **Earth & Moon** for a tracking view, or build a **Custom universe**. All calculations run in your browser. The [numerical methods](web/METHODS.md) describe the physics, validation and limits.

**[Read the 19-page report](reports/study.pdf)** · [Results](#key-scientific-results) · [Gallery](#simulation-gallery) · [Local Python simulator](#interactive-simulator) · [Quick start](#quick-start) · [11 notebooks](#jupyter-notebooks)

![Two integrated three-body systems with a small difference in starting position](animations/sensitivity.gif)

*The right-hand triple starts with a 10⁻⁶ shift in one coordinate before recentering. The two systems use the same RK4 step and softened gravitational law.*

## Overview

The [Python package](src/nbody/) integrates mutually attracting particles in two or three dimensions. The [experiments](experiments/) test circular motion, eccentric and escaping orbits, planetary perturbations, sensitivity to initial conditions and cluster evolution. A separate finite-difference study solves gravitational Poisson problems in spherical symmetry and on a Cartesian grid.

### Scientific motivation

A slowly accumulating timing error can move a body far from its predicted position while leaving the shape of its orbit nearly unchanged. Tracking the energy, angular momentum and unwrapped angle separately reveals which part of the motion each integrator reproduces. A timestep refinement study then tests whether the differences shrink at the expected rate.

## Key scientific results

### Energy conservation and orbital phase error

All four methods start from the same barycentric Sun–Earth state with a relative radius of 1 AU. The comparison below uses **1,000 analytical periods at 128 steps per period**, or 128,000 fixed steps. Values are rounded directly from [comparison.csv](data/results/comparison.csv).

| Method | Peak relative energy error | Signed final phase error (rad) | Final position error (AU) | Force evaluations |
|:--|--:|--:|--:|--:|
| Forward Euler | 0.929778 | −6027.473607 | 20.583242 | 128,000 |
| Classical RK4 | 4.977918 × 10⁻⁵ | +0.235396 | 0.234847 | 512,000 |
| Leapfrog (KDK) | 1.446282 × 10⁻⁶ | −5.041606 | 1.163601 | 128,001 |
| Velocity Verlet | 1.446282 × 10⁻⁶ | −5.041606 | 1.163601 | 128,001 |

![Peak relative energy error and absolute final phase error over one to one thousand orbits](assets/orbital-errors.png)

*The left panel measures the largest energy excursion up to each endpoint. The right panel shows the magnitude of the accumulated phase error. The two symplectic methods overlap at this scale. [Plot source](scripts/plot_orbital_errors.py) · [Long-term energy envelopes](figures/print/stability.png)*

The phase error subtracts the exact circular angle from the continuously unwrapped numerical angle. Negative values indicate lag. Position error measures the final straight-line separation, so it cannot count missed revolutions. RK4 predicted a closer final position here at roughly four times the force cost of Leapfrog. Leapfrog's energy error oscillated within a narrow range. The choice depends on the observable, timescale and available work.

### Three-body dynamics

The [three-body experiment](experiments/three_body.py) compares a figure eight, a rotating equilateral triangle, a hierarchical triple and a sensitive softened configuration. For an initial shift of 10⁻⁶, the dimensionless phase-space separation at time 18 was **0.189260** with RK4 at a step of 0.001 and **0.189238** with adaptive DOP853. Comparing the unperturbed solutions separately reveals when discretisation error becomes comparable to the signal. This measures finite-time sensitivity. [Control plots](figures/print/chaos.png) · [Data](data/results/sensitivity.csv)

### Stellar cluster evolution

Three realisations share 100 equal masses, Plummer-distributed starting positions, seed 42 and softening 0.05. At six dynamical times, the half-mass radii were 0.709, 1.089 and 3.238 for initial virial ratios of 0, 1 and 3 respectively. The diagnostic uses twice the internal kinetic energy divided by the magnitude of the softened force moment. [Evolution](figures/print/clusters.png) · [Density profiles](figures/print/profiles.png) · [Data](data/results/clusters.csv)

### Planetary and field benchmarks

- **Solar system.** Removing Jupiter while preserving the other heliocentric starting states changed the model Earth–Moon position by 0.002675 AU after 20 years. [Planetary orbits](figures/print/solar.png) · [Control data](data/results/solar_log.csv)
- **Poisson equation.** Doubling the resolution reduced maximum errors by about four in both the radial Plummer problem and the Cartesian manufactured solution. At 1,024 radial and 128 Cartesian intervals, the potential errors were 2.38 × 10⁻⁵ and 5.02 × 10⁻⁵ in code units. [Grid refinement](figures/print/poisson.png) · [Data](data/results/poisson.csv)

## Simulation gallery

<table>
<tr>
<td width="50%" align="center"><a href="animations/binary.gif"><img src="animations/binary.gif" alt="An equal-mass pair orbiting its barycentre" width="100%"></a><br><strong>Equal-mass binary</strong><br>Both stars move about their common centre of mass.</td>
<td width="50%" align="center"><a href="animations/sensitivity.gif"><img src="animations/sensitivity.gif" alt="Side-by-side baseline and perturbed gravitational triples" width="100%"></a><br><strong>Three-body sensitivity</strong><br>A small initial displacement changes the later encounters.</td>
</tr>
<tr>
<td width="50%" align="center"><a href="animations/solar.gif"><img src="animations/solar.gif" alt="Heliocentric projection of the inner planets" width="100%"></a><br><strong>Solar system evolution</strong><br>One year of inner planetary motion in the nine-body model.</td>
<td width="50%" align="center"><a href="animations/collapse.gif"><img src="animations/collapse.gif" alt="Projected positions of stars during cold collapse" width="100%"></a><br><strong>Gravitational collapse</strong><br>The central projection of an initially cold cluster.</td>
</tr>
</table>

The GIFs use integrated coordinates. Marker sizes are exaggerated for visibility. [Print figures](figures/print/) · [Dark figures](figures/dark/) · [Animation source](experiments/animations.py)

## Mathematical formulation

For a common Plummer softening length $\epsilon$, each mass responds to every other mass. The potential counts each unordered pair once, with $r_{ij}=\lVert\mathbf r_i-\mathbf r_j\rVert$.

$$
\ddot{\mathbf r}_i = G\sum_{j\ne i}m_j
\frac{\mathbf r_j-\mathbf r_i}{\left(\lVert\mathbf r_j-\mathbf r_i\rVert^2+\epsilon^2\right)^{3/2}}
$$

$$
U = -G\sum_{i=1}^{N-1}\sum_{j=i+1}^{N}\frac{m_i m_j}{\sqrt{r_{ij}^2+\epsilon^2}},
\qquad E = \frac{1}{2}\sum_i m_i\lVert\mathbf v_i\rVert^2 + U
$$

Astronomical runs use AU, solar masses and years with $G \simeq 4\pi^2$. The general integration function defaults to $G=1$. In those units, the chosen mass and length determine the dynamical time. The point-mass law follows at $\epsilon=0$. A singular unsoftened evaluation raises an error. Softening changes the physical interaction.

The continuum benchmark solves $\nabla^2\Phi=4\pi G\rho$ with a radial boundary-value solver and a separate two-dimensional five-point stencil. The particle integrator always sums direct pair forces.

## Numerical integration methods

| [Implementation](src/nbody/integrators.py) | Global order | Measured position order | Evaluations in n steps | Symplectic and reversible |
|:--|--:|--:|--:|:--|
| Forward Euler | 1 | 0.9905 | n | No |
| Classical Runge–Kutta | 4 | 4.0544 | 4n | No |
| Kick–drift–kick Leapfrog | 2 | 2.0000 | n + 1 | Yes |
| Velocity Verlet | 2 | 2.0000 | n + 1 | Yes |

The [fitted orders](data/results/orders.csv) use a quarter-orbit endpoint and decreasing timesteps. See the [error and cost plots](figures/print/convergence.png).

For position-dependent forces and a fixed step $h$, substituting the first half-kick into the drift gives the Velocity Verlet equations directly.

$$
\mathbf r_{n+1}=\mathbf r_n+h\mathbf v_n+\tfrac12h^2\mathbf a_n,
\qquad
\mathbf v_{n+1}=\mathbf v_n+\tfrac h2(\mathbf a_n+\mathbf a_{n+1})
$$

Both implementations reuse the endpoint acceleration. Their small numerical differences arise from floating-point evaluation order. SciPy DOP853 supplies an independent time integration reference with relative tolerance 2 × 10⁻¹³ and absolute tolerance 2 × 10⁻¹⁵.

## Computational performance

Direct summation visits $N(N-1)/2$ unordered pairs. The compiled symmetric loop avoids the dense displacement array. The [benchmark](experiments/performance.py) warms each backend, compares accelerations, and records five trials per size.

| Backend | Median time for one 500-body force field |
|:--|--:|
| Python pair loop | 375.36 ms |
| Vectorised NumPy | 9.02 ms |
| Numba pair loop | 0.857 ms |

These CPU timings describe one Apple M1 run. The compiled acceleration differed from the NumPy result by 1.75 × 10⁻¹⁶ in relative Frobenius norm. [Scaling and memory](figures/print/performance.png) · [Raw timings](data/results/performance.csv)

## Installation

Use Python 3.11 or later. These commands create an isolated environment on macOS or Linux. The optional `fast` extra installs Numba. Omit the extra for the NumPy fallback.

```sh
git clone https://github.com/mrmallick07/gravitational-nbody-simulation.git
cd gravitational-nbody-simulation
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt -e '.[fast]'
```

## Quick start

Run from the repository root with the environment active.

```sh
python -m pytest -q
jupyter notebook notebooks/
```

For a short numerical example, integrate a barycentric ellipse starting at periapsis. The measured first revolution should take about 2.828 years.

```python
from nbody import AU_G, integrate
from nbody.initial_conditions import binary
from nbody.orbital_elements import first_period

run = integrate(binary(e=0.5), h=0.0005, steps=6000, G=AU_G, stride=4)
position, velocity = run.relative()
print(first_period(run.t, position))
```

## Interactive simulator

**The original Python edition of Orbit Lab** runs locally using the same Python force and integration modules. In another terminal, activate the environment in the project directory and run

```sh
python -m app.server
```

Open `http://127.0.0.1:8765/` on that computer. The loopback address is local to the running server. Stop it with Ctrl+C or choose a different port with `--port 8766`.

[![Orbit Lab showing a figure-eight trajectory, live energy and angular momentum diagnostics](assets/orbit-lab-eight.png)](assets/orbit-lab-eight.png)

[View the 100-star cluster screenshot](assets/orbit-lab-cluster.png) · [Simulator source](app/)

Choose one of eight presets. Edit particle masses and three-dimensional states, then compare methods at the same physical timestep. Drag to pan and scroll to zoom. The speed slider changes target steps per wall-clock second. Changing model settings restarts the integration. The display projects positions onto the xy plane and scales the two vector families independently.

PNG exports the projection. CSV retains up to 20,000 recent diagnostic samples. A close-encounter warning at a displayed endpoint can miss a passage between updates. Use offline refinement for quantitative conclusions.

## Jupyter notebooks

The notebooks combine short executable calculations with archived measurements and figures. Run each from its first cell using the project environment.

| No. | Notebook | Scientific objective |
|:--:|:--|:--|
| 01 | [Newtonian gravity and units](notebooks/01_Newtonian_Gravity_and_Units.ipynb) | Verify the inverse-square law and locate the scale at which softening changes it. |
| 02 | [Two-body problem](notebooks/02_Two_Body_Problem.ipynb) | Predict conic geometry, escape speed and return time from barycentric initial data. |
| 03 | [Numerical integrators](notebooks/03_Numerical_Integrators.ipynb) | Derive the equivalence of two second-order maps and compare force costs. |
| 04 | [Conservation laws](notebooks/04_Conservation_Laws.ipynb) | Measure how orbital phase changes while energy error stays small. |
| 05 | [Convergence and error analysis](notebooks/05_Convergence_and_Error_Analysis.ipynb) | Estimate position and velocity orders at a common physical endpoint. |
| 06 | [Solar system](notebooks/06_Solar_System.ipynb) | Isolate Jupiter's influence using matched heliocentric initial conditions. |
| 07 | [Three-body chaos](notebooks/07_Three_Body_Chaos.ipynb) | Compare finite-time separation with numerical error under refinement. |
| 08 | [Star cluster dynamics](notebooks/08_Star_Cluster_Dynamics.ipynb) | Examine contraction, virial balance and expansion at a common random seed. |
| 09 | [Computational performance](notebooks/09_Computational_Performance.ipynb) | Benchmark direct force kernels and verify their numerical agreement. |
| 10 | [Gravitational Poisson equation](notebooks/10_Gravitational_Poisson_Equation.ipynb) | Separate spatial discretisation error from iterative residual in two boundary problems. |
| 11 | [Interactive simulator](notebooks/11_Interactive_Simulator.ipynb) | Check that splitting a run into display batches preserves the numerical trajectory. |

## Repository structure

| Directory | Contents |
|:--|:--|
| [src/nbody](src/nbody/) | Force kernels, solvers, initial conditions and physical diagnostics |
| [experiments](experiments/) | Numerical studies, plotting and animation scripts |
| [notebooks](notebooks/) | Eleven executed notebooks |
| [data](data/) | Source conventions, measured tables and sampling notes |
| [figures](figures/) · [animations](animations/) · [assets](assets/) | Academic figures, GIFs, comparison chart and simulator screenshots |
| [web](web/) | Static 3D Orbit Lab, browser physics, tests and [asset credits](web/ASSET_CREDITS.md) |
| [app](app/) | Local Python server and browser interface |
| [tests](tests/) · [scripts](scripts/) | Scientific tests, reproduction and browser checks |
| [reports](reports/) | Scientific report and editable LaTeX |

## Reproducibility

The recorded experiments used Python 3.14.6, NumPy 2.4.6, SciPy 1.18.0, Matplotlib 3.11.0, Numba 0.65.1, pandas 3.0.3 and Pillow 12.3.0. The cluster generator defaults to seed 42. Floating-point rounding, sensitive trajectories and timings can vary across platforms.

The [test workflow](.github/workflows/tests.yml) runs the automated suite on Ubuntu with Python 3.12 and Numba. Tests cover pair symmetry, force direction, energy, angular momentum, timestep order, reversibility, softening, Poisson solutions and browser batching. The workflow skips long integrations.

To regenerate selected outputs or the full archive, use the commands below. The full script overwrites generated CSVs, figures, animations and notebook outputs. Preserve local changes first.

```sh
# Run individual studies
python -m experiments.integrator_comparison
python -m experiments.convergence
python scripts/plot_orbital_errors.py

# Alternatively, rebuild the entire experimental archive
sh scripts/reproduce.sh
python scripts/plot_orbital_errors.py
```

The [data guide](data/README.md) describes units, sampling and missing values. [Planetary inputs](data/initial_conditions/README.md) document the epoch, mass parameters and frame. The optional [browser smoke test](scripts/check_app.py) requires Playwright for Python, Chrome and a running local server.

## Scientific report

**[Read the 19-page scientific report (PDF)](reports/study.pdf)** · [Editable LaTeX](reports/study.tex)

The report derives the integration maps, describes the controls and interprets the measured results. Compile from `reports/` using `tectonic study.tex`. The supplied PDF and README record the archived measurements. Update the numerical text separately if changing the experiments.

## Limitations

- The planetary model uses approximate J2000 elements and represents Earth and Moon by their barycentre. It omits relativistic precession and individual lunar motion.
- The irregular triple uses softening of 0.16. A transient increase in separation does not establish an asymptotic Lyapunov exponent.
- Gaussian cluster velocities rescaled to global virial balance need not represent an equilibrium distribution. Instantaneous unbinding can reverse.
- The radial Poisson benchmark uses an analytical outer boundary. The Cartesian problem uses a manufactured source.

## Future work

Test the cluster statistics across seeds and particle counts, measure perturbation growth with repeated renormalisation, and compare a Barnes–Hut implementation against the direct force kernel at fixed accuracy.

## References

1. NASA/JPL Solar System Dynamics. [Approximate positions of the planets](https://ssd.jpl.nasa.gov/planets/approx_pos.html) and [astrodynamic parameters](https://ssd.jpl.nasa.gov/astro_par.html).
2. Hairer, Lubich and Wanner. [Geometric numerical integration illustrated by the Störmer–Verlet method](https://doi.org/10.1017/S0962492902000144).
3. Chenciner and Montgomery. [A remarkable periodic solution of the three-body problem in the case of equal masses](https://ftp.gwdg.de/pub/misc/EMIS/journals/Annals/152_3/chencine.pdf). See also [Montgomery's initial coordinates](https://people.ucsc.edu/~rmont/NbdyB.html).
4. Bovy. [Examples of spherical potentials](https://galaxiesbook.org/chapters/I-01.-Gravitation_4-Examples-of-spherical-potentials.html).
5. SciPy. [Initial value problems and DOP853](https://docs.scipy.org/doc/scipy/reference/generated/scipy.integrate.solve_ivp.html).

## Author

**[Hannan Ali Mallick](https://github.com/mrmallick07)**
MSc Astrophysics · School of Astrophysics · Presidency University, Kolkata

[Software citation metadata](CITATION.cff)

## Acknowledgements

OpenAI Codex assisted with implementation, testing, visualisation and documentation. This is an independent educational project. The affiliation identifies the author and implies no institutional supervision, endorsement or peer review.

## License

The [MIT license](LICENSE) covers the original project code. Third-party software, data and referenced materials remain subject to their respective terms. See the [source and attribution notes](data/initial_conditions/README.md).
