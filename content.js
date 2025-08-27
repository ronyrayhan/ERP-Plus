(function() {
    function insertButtonWhenModalVisible(modal) {
        if (modal.querySelector('#autoShippingBtn')) return;

        const checkVisibility = setInterval(() => {
            const style = window.getComputedStyle(modal);
            if (style.display !== 'none' && style.visibility !== 'hidden') {
                clearInterval(checkVisibility);

                const footer = modal.querySelector('.modal-footer');
                if (!footer) return;

                const btn = document.createElement('button');
                btn.id = 'autoShippingBtn';
                btn.type = 'button';
                btn.className = 'tw-dw-btn tw-dw-btn-warning tw-text-white';
                btn.textContent = 'Auto Fill';

                const updateBtn = footer.querySelector('button[type="submit"]');
                if (updateBtn) footer.insertBefore(btn, updateBtn);

                btn.addEventListener('click', () => {
                    const details = modal.querySelector('#shipping_address');
                    const address = modal.querySelector('#shipping_details');
                    const status = modal.querySelector('#shipping_status');

                    if (details && address) {
                        address.value = details.value;
                        address.dispatchEvent(new Event("input", { bubbles: true }));
                        address.dispatchEvent(new Event("change", { bubbles: true }));
                    }

                    if (status) {
                        status.value = 'packed';
                        status.dispatchEvent(new Event("input", { bubbles: true }));
                        status.dispatchEvent(new Event("change", { bubbles: true }));
                    }

                    // 🔑 Click Update button automatically after filling
                    if (updateBtn) {
                        setTimeout(() => updateBtn.click(), 500);
                    }
                });
            }
        }, 50);
    }

    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node.nodeType !== 1) continue;
                const modal = node.matches('.modal-content') ? node : node.querySelector('.modal-content');
                if (modal) insertButtonWhenModalVisible(modal);
            }
        }
    });

    observer.observe(document.body, { childList: true, subtree: true });
})();
