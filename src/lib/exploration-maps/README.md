# Exploration map data

Generated with scripts/generate-exploration-maps.mjs. Country boundaries and city coordinates come from Natural Earth (public domain). Views use a regional azimuthal equal-area projection; labels are offset from their geographic markers to avoid overlap. Country views focus on the region containing the available cities.

- Boundaries: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
- Boundary SHA-256: 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f
- Detailed country boundaries: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson
- Detailed boundary SHA-256: 3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb
- City coordinates: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson
- City SHA-256: fd3fa867a320cbd5c5b6bb5bc550afeec2939fb2cef688e508007282a55ac42f

The maps follow the countries/cities in src/lib/records.ts. Run the generator when that catalog changes. Map assets load on demand; no external map service or runtime projection library is required.
