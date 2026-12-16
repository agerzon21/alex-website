import { saw, startTracking } from '../site/track';

// The page is complete without this. It only counts the visit, the same way as the home page does.
startTracking();
const project = document.querySelector<HTMLElement>('[data-project]')?.dataset.project;
if (project) saw(project);
