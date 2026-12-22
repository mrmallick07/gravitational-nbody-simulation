# Orbit Lab numerical methods

Orbit Lab advances an interacting Newtonian system in a dedicated browser worker. The [Python project](../README.md) remains the quantitative study. The app is an exploratory model developed with AI assistance.

## Coordinates and units

Positions and velocities use JavaScript double-precision numbers. In astronomical presets, distances are in AU, masses in solar masses and time in years of 365.25 days, with G = 4π². In the triples and clusters, G = 1 in consistent code units L, M, T. Energy is in M L²/T², linear momentum in M L/T and angular momentum in M L²/T. The renderer maps (x,y,z) to (x,z,−y) and subtracts the tracking origin before projecting. The editor places a body on the chosen constant-z plane. A drag sets a velocity in that plane. The three component fields allow exact edits.

For every unordered pair let **r** = **x**ⱼ − **x**ᵢ. Add G mⱼ **r** / (|**r**|² + ε²)^(3/2) to **a**ᵢ and the reciprocal mass-weighted contribution to **a**ⱼ. Potential energy sums −G mᵢ mⱼ / √(|**r**|² + ε²) once per pair. Softening changes close-range physics. Point masses with zero separation and zero softening are singular. A test particle has a small positive mass and exerts a reciprocal force.

## Integration

The default leapfrog advances velocity by a half kick, drifts with this velocity for h, and finishes the second half kick with the new force. Velocity Verlet computes the drift using the quadratic position formula and the kick using average endpoint acceleration. They agree up to rounding for this position-dependent force. Classical RK4 uses four stages. Forward Euler uses only the starting derivatives and typically gains energy in a bound orbit.

Playback accumulates a target time and spends it in whole steps of size h. At the worker budget (roughly 10 ms in groups of eight or 8,192 steps) excess whole steps are dropped and the speed indicator warns. Hidden tabs stop requesting steps. The close-encounter flag uses h √[G(mᵢ+mⱼ)/(r²+ε²)^(3/2)] > 0.08. It is a resolution heuristic. Rapid flybys can cross between samples. Reduce h, repeat and compare before trusting a result.

Trails store physical-time samples in circular buffers. Some presets seed their trails by backwards integration from the initial state. Earth–Moon trails subtract Earth's position at each sample. Other trails use the inertial frame, including during camera tracking. The optional planetary conics are two-body guides at scene load. Dashed predictions integrate a separate copy, with mergers disabled and a shorter horizon at high N. Direction arrows have normalized display lengths. The approximate circular tool uses the local softened pair force and the reference velocity. The x-y tangent is perpendicular to the separation.

## Diagnostics and collisions

Energy drift is (E − E₀)/|E₀|. Near zero energy it uses K₀ + |U₀| for scale. The zero-energy empty system shows zero drift. Editing, changing solver settings, loading or merging creates a new reference and clears the sampled series. The CSV stores up to 4,096 recent samples. The live plot uses the latest 350. Merger ΔE accumulates signed changes in orbital mechanical energy since the last initialization. An inelastic merger combines mass, mass-weighted position and momentum and adds volumes for the new radius. Internal angular momentum, heating and ejecta are unresolved. Decorative shell and debris particles carry no mass. Collisions are tested at step boundaries using collision radii, independently of the enhanced visual radii.

An osculating Kepler fit uses the relative position, relative velocity and sum of the two masses. The app suppresses elements when softening is present or when the sum of external differential accelerations exceeds 1% of relative two-body gravity. The period is only shown for bound fits. The criterion cannot guarantee long-term stability.

## Initial states and visual limits

- [Planetary input data](../data/initial_conditions/README.md) supply the Python-generated barycentric J2000 state. Earth in the nine-body view represents the Earth–Moon system. In the lunar view the system mass is split at 0.00257 AU with an approximately circular inclined relative velocity and the Sun retained. This is an illustrative epoch.
- The figure eight uses the Python study's time-reversed choreography. The chaotic triple is softened at 0.055 code lengths. Cluster seeds produce reproducible Plummer radii or a cold uniform sphere, with softened gravity and normalized total mass. The virial control is 2K/|Σ m **x**·**a**|. The Plummer velocities are scaled Gaussians, without an equilibrium guarantee.
- The compact object has 4 million solar masses. Motions are Newtonian. The lensed arcs and shadow are an artistic shader without a relativistic light solver, event-horizon dynamics or hydrodynamics. Stellar hues, surface activity, illumination, ring shadows, spins and ambient sound are illustrative. The simulation does not model stellar evolution.
- Enhanced display sizes vary with zoom in the planetary view. Physical mode uses model radii, some assigned for demonstrations. No radius multiplier changes orbital coordinates. Large systems use instanced markers. The direct pair calculation scales quadratically and the editor allows up to 384 bodies. Graphics quality sets default particle count on entering a cluster, pixel-ratio cap, noise detail, glow, background stars and flash complexity. Trail length is independently adjustable.

## Reproduction

From the project root, run `python web/tests/reference.py` in the scientific Python environment to rebuild the checked-in fixtures from the existing engine. Under `web/` run `npm ci`, `npm test` and `npm run build` with Node 24. Run `npm run dev` for local development or `npm run preview` after building. Open the project URL printed by Vite. The worker requires HTTP or HTTPS.

Six fixtures cover circular, eccentric, binary, figure-eight, softened 3D and planetary motion. For each method, tests compare starting acceleration and 512-step positions, velocities, energy and angular momentum with Python. The absolute component tolerance is 2 × 10⁻¹⁰ to allow differences in floating-point summation. The largest measured absolute difference in the local run was 7.72 × 10⁻¹⁴. A separate 12,000-step binary test measured peak relative energy drift 2.91 × 10⁻⁶ and absolute angular momentum change 1.07 × 10⁻¹⁴. KDK and Verlet positions must agree within 10⁻⁹ in that test. Those results apply to these inputs and step sizes only.

## Publishing

Push reviewed changes under `web/` to `main` or run [Orbit Lab Pages](../.github/workflows/orbit-pages.yml) manually. The workflow tests, builds and uploads only `web/dist`. The [original simulator](../app/) still runs separately via `python -m app.server`.
