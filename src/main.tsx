import { render } from 'preact';
import { Controller } from './controller';
import { createStore } from './storage/store';
import './styles.css';
import { App } from './ui/App';

const controller = new Controller(createStore(() => window.localStorage));
render(<App controller={controller} />, document.getElementById('app')!);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Offline use. If registration fails the app still works while online.
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}
