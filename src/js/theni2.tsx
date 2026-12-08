import { render } from 'preact';
import { Layout } from './layout';
import Theni2App from './components/Theni2App';

// Initialize the shared Layout (for Nav, Title, and Control Panel Shell)
// We pass an empty div for contentHTML because Preact will portal into it.
export function init() {
    Layout.init({
        title: 'தமிழ்த் தேனி 2026 - Theni 2',
        moduleLabel: 'Theni 2',
        contentHTML: '', // Preact Portals into #controlContent
        timerDisplay: '00:20',
        injectNavigation: false, // Preact renders .navigation manually for consistency
    });

    // Render the App
    const mountNode = document.getElementById('preact-root');
    if (mountNode) {
        render(<Theni2App />, mountNode);
    } else {
        console.error('Mount node #preact-root not found');
    }
}

// Auto-run if in browser environment (not test)
if (typeof window !== 'undefined' && typeof process === 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
}
