// One style file per builder area, picked up automatically (no list to edit): src/styles/areas/*.css
// Imported by main.tsx after ./app.css, so the area files load after the shared rules and an area rule
// of the same specificity wins. (An eager glob in main.tsx itself is hoisted above every import.)
import.meta.glob('./areas/*.css', { eager: true });
