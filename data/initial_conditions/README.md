# Planet inputs

JPL SSD [Table 1](https://ssd.jpl.nasa.gov/planets/approx_pos.html), 1800–2050 fit at J2000.0 (JD 2451545.0 TDB), mean ecliptic and equinox of J2000. Heliocentric a in AU, dimensionless e, inclination I, mean longitude L, longitude of perihelion and ascending node in degrees. We freeze these elements and infer two-body velocities, ignoring fit rates. The output is a Newtonian educational model, unsuitable as an ephemeris.

[DE440 mass parameters](https://ssd.jpl.nasa.gov/astro_par.html) in km³/s² divided by solar GM = 132712440041.279419 give masses. Earth denotes the Earth–Moon barycentre with combined GM = 398600.435507 + 4902.800118. Mars through Neptune use system masses. Orbital motion uses the rounded year convention described in the README.

Figure-eight coordinates follow [Montgomery's notes](https://people.ucsc.edu/~rmont/NbdyB.html) with all velocities time-reversed. Unit masses, G=1. Other triples are constructed test cases.
