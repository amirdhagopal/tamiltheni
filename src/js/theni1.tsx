import { render } from 'preact';
import Theni1App from './components/Theni1App';
import { Layout } from './layout';

function init() {
    Layout.init({
        title: 'தமிழ்த் தேனி 2026 - Theni 1',
        moduleLabel: 'Theni 1',
        contentHTML: '',
        timerDisplay: '00:08',
        injectNavigation: false,
    });

    const mountNode = document.getElementById('preact-root');
    if (mountNode) {
        render(<Theni1App />, mountNode);
    } else {
        console.error('Mount node #preact-root not found');
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
