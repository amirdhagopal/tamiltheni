import { getDefaultListUrl, loadManifest, withListParam } from './manifest';

let activeListId: string | undefined;

async function initHome(): Promise<void> {
    const manifest = await loadManifest();
    activeListId = manifest.id;

    const subtitleEl = document.getElementById('homeSubtitle');
    if (subtitleEl && manifest.subtitle) {
        subtitleEl.textContent = manifest.subtitle;
    }

    if (!manifest.isDefault) {
        // Propagate ?list=<id> to every module card link
        document.querySelectorAll<HTMLAnchorElement>('main.grid a.card').forEach((link) => {
            const href = link.getAttribute('href');
            if (href) {
                link.setAttribute('href', withListParam(href, manifest.id));
            }
        });

        const bannerEl = document.getElementById('activeListBanner');
        if (bannerEl) {
            bannerEl.hidden = false;
            bannerEl.textContent = '';

            const labelSpan = document.createElement('span');
            labelSpan.textContent = `Word List: ${manifest.label}`;

            const resetLink = document.createElement('a');
            resetLink.href = getDefaultListUrl();
            resetLink.textContent = 'Switch to Official';
            resetLink.className = 'active-list-reset';

            bannerEl.appendChild(labelSpan);
            bannerEl.appendChild(resetLink);
        }
    }
}

function setupHomeInteractions(): void {
    const modal = document.getElementById('keyboardHelpModal');

    document.addEventListener('keydown', (e) => {
        if (!modal) return;

        if (e.key === 'Escape' && modal.classList.contains('show')) {
            modal.classList.remove('show');
            return;
        }

        if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            modal.classList.add('show');
            return;
        }

        if (modal.classList.contains('show')) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        switch (e.key) {
            case '1':
                window.location.href = withListParam('html/theni1.html', activeListId);
                break;
            case '2':
                window.location.href = withListParam('html/theni2.html', activeListId);
                break;
            case '3':
            case '4':
                window.location.href = withListParam('html/theni34.html', activeListId);
                break;
            case '5':
                window.location.href = withListParam('html/theni5.html', activeListId);
                break;
        }
    });

    document.getElementById('showHelpBtn')?.addEventListener('click', () => {
        modal?.classList.add('show');
    });
    document.getElementById('closeKeyboardHelp')?.addEventListener('click', () => {
        modal?.classList.remove('show');
    });
    modal?.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.remove('show');
    });
}

function startHome(): void {
    setupHomeInteractions();
    void initHome();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startHome);
} else {
    startHome();
}
