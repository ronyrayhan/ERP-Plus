(function() {
    // ===== 0. Cleanup previous script =====
    if (window.invoiceObserver) window.invoiceObserver.disconnect();
    if (window.invoiceBatchProcessor) clearTimeout(window.invoiceBatchProcessor);
    
    document.querySelectorAll('.invoice-select, .direct-print-btn, .direct-view-btn, .direct-shipping-btn, #print-selected-btn, #view-selected-btn, #edit-shipping-btn, #select-all-invoices, #selected-counter, #invoice-btn-wrapper, #silent-bulk-btn, #bulk-status-select, #selected-count, #select-all').forEach(el => el.remove());

    // ===== 1. Check if we're on the right page =====
    const table = document.querySelector('table');
    if (!table) return;
    
    // ===== 2. Utility functions =====
    const utils = {
        showNotification: function(message, type = 'info') {
            const existingNote = document.getElementById('invoice-helper-notification');
            if (existingNote) existingNote.remove();
            
            const notification = document.createElement('div');
            notification.id = 'invoice-helper-notification';
            notification.classList.add('print-hide');
            
            notification.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                padding: 15px 20px;
                border-radius: 4px;
                background: #333;
                color: white;
                z-index: 10000;
                font-weight: bold;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                transition: opacity 0.3s;
            `;
            
            const colors = {
                info: '#17a2b8',
                success: '#28a745',
                warning: '#ffc107',
                error: '#dc3545'
            };
            notification.style.backgroundColor = colors[type] || colors.info;
            
            notification.textContent = message;
            document.body.appendChild(notification);
            
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.style.opacity = '0';
                    setTimeout(() => notification.remove(), 300);
                }
            }, 3000);
        },
        
        updateCounter: function() {
            const checkboxes = document.querySelectorAll('.invoice-select');
            const checked = document.querySelectorAll('.invoice-select:checked');
            const counter = document.getElementById('selected-counter');
            const countDisplay = document.getElementById('selected-count');
            
            if (counter) {
                counter.textContent = `Selected: ${checked.length}/${checkboxes.length}`;
            }
            
            if (countDisplay) {
                countDisplay.textContent = `Selected: ${checked.length}`;
            }
            
            const selectAll = document.getElementById('select-all-invoices');
            //const selectAllSimple = document.getElementById('select-all');
            
            if (selectAll) {
                selectAll.checked = checkboxes.length > 0 && checked.length === checkboxes.length;
                selectAll.indeterminate = checked.length > 0 && checked.length < checkboxes.length;
            }
            
           // if (selectAllSimple) {
           //     selectAllSimple.checked = checkboxes.length > 0 && checked.length === checkboxes.length;
           // }
            
            const printBtn = document.getElementById('print-selected-btn');
            const viewBtn = document.getElementById('view-selected-btn');
            const shippingBtn = document.getElementById('edit-shipping-btn');
            const hasSelection = checked.length > 0;
            
            if (printBtn) printBtn.disabled = !hasSelection;
            if (viewBtn) viewBtn.disabled = !hasSelection;
            if (shippingBtn) shippingBtn.disabled = !hasSelection;
        },
        
        createOverlay: function() {
            if (document.getElementById('bulk-overlay')) return;

            const overlay = document.createElement('div');
            overlay.id = 'bulk-overlay';
            Object.assign(overlay.style, {
                position: 'fixed',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                background: 'rgba(0,0,0,0.6)',
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '20px',
                backdropFilter: 'blur(4px)'
            });

            const card = document.createElement('div');
            Object.assign(card.style, {
                background: '#1e1e2f',
                borderRadius: '12px',
                padding: '30px',
                width: '90%',
                maxWidth: '600px',
                boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                display: 'flex',
                flexDirection: 'column',
                gap: '15px',
            });

            const title = document.createElement('h2');
            title.textContent = '🚚 Bulk Shipping Update';
            Object.assign(title.style, {
                margin: 0,
                color: '#fff',
                fontFamily: 'Arial, sans-serif',
                fontSize: '1.5rem',
            });

            const logBox = document.createElement('div');
            logBox.id = 'bulk-log';
            Object.assign(logBox.style, {
                height: '300px',
                overflowY: 'auto',
                background: '#2a2a3d',
                padding: '15px',
                borderRadius: '8px',
                fontFamily: 'monospace',
                fontSize: '14px',
                color: '#ccc',
            });

            const closeBtn = document.createElement('button');
            closeBtn.textContent = 'Close';
            Object.assign(closeBtn.style, {
                padding: '10px 20px',
                border: 'none',
                borderRadius: '6px',
                background: '#ff4d4f',
                color: '#fff',
                cursor: 'pointer',
                fontWeight: 'bold',
                alignSelf: 'flex-end',
                transition: '0.3s',
            });
            closeBtn.onmouseover = () => closeBtn.style.background = '#e04141';
            closeBtn.onmouseout = () => closeBtn.style.background = '#ff4d4f';
            closeBtn.onclick = () => overlay.remove();

            card.appendChild(title);
            card.appendChild(logBox);
            card.appendChild(closeBtn);
            overlay.appendChild(card);
            document.body.appendChild(overlay);
        },
        
        logToOverlay: function(msg, type = 'info') {
            const logBox = document.getElementById('bulk-log');
            if (!logBox) return;

            const line = document.createElement('div');
            line.textContent = msg;
            line.style.marginBottom = '4px';
            line.style.transition = '0.3s';

            if (type === 'success') line.style.color = '#4CAF50';
            if (type === 'error') line.style.color = '#FF5252';
            if (type === 'info') line.style.color = '#9E9E9E';

            logBox.appendChild(line);
            logBox.scrollTop = logBox.scrollHeight;
        },
        
        updateUIStatus: function(orderId, status) {
            const row = document.querySelector(`tr td a[data-href*="/edit-shipping/${orderId}"]`);
            if (!row) return;
            const statusSpan = row.querySelector('span.label');
            if (statusSpan) {
                statusSpan.textContent = status;
                statusSpan.classList.add('text-green-600');
            }
        },
        
        completelySilentUpdate: async function(orderId, newStatus) {
            try {
                this.logToOverlay(`🔄 Updating order ${orderId} to "${newStatus}"...`, 'info');

                const formUrl = `/sells/edit-shipping/${orderId}`;
                const response = await fetch(formUrl, {
                    method: 'GET',
                    headers: { 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'text/html' }
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const htmlText = await response.text();

                const parser = new DOMParser();
                const doc = parser.parseFromString(htmlText, 'text/html');
                const form = doc.querySelector('form');
                if (!form) throw new Error('Form not found');

                const csrfToken = form.querySelector('input[name="_token"]').value;
                const methodOverride = form.querySelector('input[name="_method"]').value;
                const actionUrl = form.action;

                const formData = new FormData();
                formData.append('_token', csrfToken);
                formData.append('_method', methodOverride);
                formData.append('shipping_status', newStatus);

                const submitResponse = await fetch(actionUrl, {
                    method: 'POST',
                    body: formData,
                    headers: { 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'application/json' }
                });

                if (!submitResponse.ok) throw new Error(`HTTP ${submitResponse.status}`);
                const data = await submitResponse.json();

                this.logToOverlay(`✅ Order ${orderId} updated successfully.`, 'success');
                this.updateUIStatus(orderId, newStatus);
            } catch (err) {
                this.logToOverlay(`❌ Failed order ${orderId}: ${err}`, 'error');
            }
        }
    };

    // ===== 3. Add Print Selected + View Selected + Edit Shipping buttons =====
    const wrapper = document.createElement('div');
    wrapper.id = 'invoice-btn-wrapper';
    wrapper.style.cssText = `
        margin: 10px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 10px 20px;
        font-size: 0.95rem;
        font-weight: 600;
        border: 2px solid #4f46e5;
        border-radius: 8px;
        background-color: white;
        color: #4f46e5;
        cursor: pointer;
    `;

    // Set event listeners for active effect
    wrapper.onmousedown = function() {
        this.style.backgroundColor = '#e0e7ff';
        this.style.borderColor = '#7c3aed';
    };

    wrapper.onmouseup = function() {
        this.style.backgroundColor = 'white';
        this.style.borderColor = '#4f46e5';
    };
    
    // Print Selected button
    const printBtn = document.createElement('button');
    printBtn.id = 'print-selected-btn';
    printBtn.className = 'btn btn-outline-primary btn-sm';
    printBtn.innerHTML = '<i class="fas fa-print"></i> Print Selected';
    printBtn.disabled = true;
    printBtn.addEventListener('click', () => {
        const selectedRows = Array.from(document.querySelectorAll('.invoice-select:checked'))
            .map(cb => cb.closest('tr'))
            .filter(row => row.querySelector('a.print-invoice[data-href*="/print"]'));
            
        if (!selectedRows.length) {
            utils.showNotification('No printable invoices selected!', 'warning');
            return;
        }

        utils.showNotification(`Printing ${selectedRows.length} invoices...`, 'info');
        
        let i = 0;
        function printNext() {
            if (i < selectedRows.length) {
                const row = selectedRows[i];
                const printLink = row.querySelector('a.print-invoice[data-href*="/print"]');
                if (printLink) {
                    printLink.click();
                    utils.showNotification(`Printing invoice ${i+1} of ${selectedRows.length}`, 'info');
                }
                i++;
                window.invoiceBatchProcessor = setTimeout(printNext, 2000);
            } else {
                utils.showNotification('Finished printing all selected invoices', 'success');
            }
        }
        printNext();
    });

    // View Selected button
    const viewBtn = document.createElement('button');
    viewBtn.id = 'view-selected-btn';
    viewBtn.className = 'btn btn-outline-info btn-sm';
    viewBtn.innerHTML = '<i class="fas fa-eye"></i> View Selected';
    viewBtn.disabled = true;
    viewBtn.addEventListener('click', () => {
        const selectedRows = Array.from(document.querySelectorAll('.invoice-select:checked'))
            .map(cb => cb.closest('tr'))
            .filter(row => row.querySelector('a.btn-modal[data-container=".view_modal"]'));
            
        if (!selectedRows.length) {
            utils.showNotification('No viewable invoices selected!', 'warning');
            return;
        }

        utils.showNotification(`Viewing ${selectedRows.length} invoices...`, 'info');
        
        let i = 0;
        let isProcessing = false;
        
        function showNext() {
            if (isProcessing || i >= selectedRows.length) {
                if (i >= selectedRows.length) {
                    utils.showNotification('Finished viewing all selected invoices', 'success');
                }
                return;
            }
            
            isProcessing = true;
            const row = selectedRows[i];
            i++;
            
            const viewLink = row.querySelector('a.btn-modal[data-container=".view_modal"]');
            if (!viewLink) {
                isProcessing = false;
                showNext();
                return;
            }
            
            utils.showNotification(`Viewing invoice ${i} of ${selectedRows.length}`, 'info');
            viewLink.click();
            
            const modal = document.querySelector('.view_modal');
            if (!modal) {
                isProcessing = false;
                window.invoiceBatchProcessor = setTimeout(showNext, 1000);
                return;
            }
            
            const observer = new MutationObserver(function(mutations) {
                mutations.forEach(function(mutation) {
                    if (mutation.attributeName === 'style' || mutation.attributeName === 'class') {
                        const display = modal.style.display;
                        const isHidden = modal.classList.contains('hidden') || display === 'none' || display === '';
                        
                        if (isHidden) {
                            observer.disconnect();
                            isProcessing = false;
                            window.invoiceBatchProcessor = setTimeout(showNext, 500);
                        }
                    }
                });
            });
            
            observer.observe(modal, { attributes: true, attributeFilter: ['style', 'class'] });
        }
        
        showNext();
    });

    // Edit Shipping button - Opens individual modals for each selected invoice
const shippingBtn = document.createElement('button');
shippingBtn.id = 'edit-shipping-btn';
shippingBtn.className = 'btn btn-outline-warning btn-sm';
shippingBtn.innerHTML = '<i class="fas fa-truck"></i> Edit Shipping';
shippingBtn.disabled = true;

// Attach the new bulk handler **here**, immediately after creation
shippingBtn.addEventListener('click', () => {
    const selectedCheckboxes = Array.from(document.querySelectorAll('.invoice-select:checked'));
    if (!selectedCheckboxes.length) {
        utils.showNotification('No invoices selected!', 'warning');
        return;
    }

    utils.showNotification(`Starting bulk edit for ${selectedCheckboxes.length} invoices...`, 'info');

    // Collect order IDs from currently selected invoices
    const selectedOrderIds = selectedCheckboxes.map(cb => {
        const link = cb.closest('tr').querySelector('a[data-href*="/edit-shipping/"]');
        return link ? link.getAttribute('data-href').match(/\/edit-shipping\/(\d+)/)[1] : null;
    }).filter(Boolean);

    let i = 0;

    function openNextInvoice() {
        if (i >= selectedOrderIds.length) {
            utils.showNotification('Finished editing all selected invoices', 'success');
            return;
        }

        const orderId = selectedOrderIds[i];
        i++;

        // Re-query the row for this orderId in case Laravel refreshed the table
        const link = document.querySelector(`a[data-href*="/edit-shipping/${orderId}"]`);
        if (!link) {
            // Retry if the row/link hasn't appeared yet
            setTimeout(openNextInvoice, 500);
            return;
        }

        utils.showNotification(`Editing invoice ${i} of ${selectedOrderIds.length}`, 'info');
        link.click();

        const modal = document.querySelector('.view_modal');
        if (!modal) {
            // Retry if modal hasn't appeared yet
            setTimeout(openNextInvoice, 500);
            return;
        }

        // Observe modal close
        const observer = new MutationObserver(mutations => {
            for (const mutation of mutations) {
                if (mutation.attributeName === 'style' || mutation.attributeName === 'class') {
                    const display = modal.style.display;
                    const isHidden = modal.classList.contains('hidden') || display === 'none' || display === '';
                    if (isHidden) {
                        observer.disconnect();
                        setTimeout(openNextInvoice, 500); // Move to next invoice
                        break;
                    }
                }
            }
        });

        observer.observe(modal, { attributes: true, attributeFilter: ['style', 'class'] });
    }

    openNextInvoice();
});


    // Cancel button
    const cancelBtn = document.createElement('button');
    cancelBtn.id = 'cancel-batch-btn';
    cancelBtn.className = 'btn btn-outline-danger btn-sm';
    cancelBtn.innerHTML = '<i class="fas fa-stop-circle"></i> Cancel Batch';
    cancelBtn.addEventListener('click', () => {
        if (window.invoiceBatchProcessor) {
            clearTimeout(window.invoiceBatchProcessor);
            utils.showNotification('Batch operation cancelled', 'warning');
        }
    });

    wrapper.appendChild(printBtn);
    wrapper.appendChild(viewBtn);
    wrapper.appendChild(shippingBtn);
    wrapper.appendChild(cancelBtn);
    table.parentNode.insertBefore(wrapper, table);

    // ===== 4. Add Select All + Counter =====
    const selectionHeader = document.createElement('div');
    selectionHeader.style.cssText = 'margin: 10px; display: flex; align-items: center; flex-wrap: wrap; gap: 10px;';

    const selectAll = document.createElement('input');
    selectAll.type = 'checkbox';
    selectAll.id = 'select-all-invoices';
    selectAll.style.marginRight = '5px';

    const label = document.createElement('label');
    label.htmlFor = 'select-all-invoices';
    label.innerText = 'Select All';
    label.style.cursor = 'pointer';

    const counter = document.createElement('span');
    counter.id = 'selected-counter';
    counter.style.cssText = 'margin-left: 15px; font-weight: bold;';
    counter.textContent = 'Selected: 0/0';

    selectAll.addEventListener('change', function() {
        const allCheckboxes = document.querySelectorAll('.invoice-select');
        allCheckboxes.forEach(cb => cb.checked = this.checked);
        utils.updateCounter();
    });

    selectionHeader.appendChild(selectAll);
    selectionHeader.appendChild(label);
    selectionHeader.appendChild(counter);
    table.parentNode.insertBefore(selectionHeader, table);

    // ===== 5. Add Bulk Silent Update Controls =====
    function addBulkControls() {
        const bulkWrapper = document.createElement('div');
        Object.assign(bulkWrapper.style, {
            display: 'flex',
            gap: '10px',
            alignItems: 'center',
            flexWrap: 'wrap',
            margin: '15px 0',
            padding: '10px',
            borderRadius: '10px',
            background: '#f4f4f5',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        });

       // const selectAllSimple = document.createElement('input');
       // selectAllSimple.type = 'checkbox';
       // selectAllSimple.id = 'select-all';
       // selectAllSimple.addEventListener('change', () => {
//document.querySelectorAll('.invoice-select').forEach(cb => cb.checked = selectAllSimple.checked);
       //     utils.updateCounter();
      //  });

        const selectAllLabel = document.createElement('label');
        selectAllLabel.setAttribute('for', 'select-all');
        selectAllLabel.textContent = ' Select All';

        const countDisplay = document.createElement('span');
        countDisplay.id = 'selected-count';
        countDisplay.textContent = 'Selected: 0';
        Object.assign(countDisplay.style, { fontWeight: '600', marginLeft: '10px' });

        const select = document.createElement('select');
        select.id = 'bulk-status-select';
        Object.assign(select.style, {
            padding: '8px',
            borderRadius: '6px',
            border: '1px solid #ccc',
            background: '#fff',
            cursor: 'pointer',
        });

        ['ordered','packed','shipped','delivered','cancelled'].forEach(st => {
            const opt = document.createElement('option');
            opt.value = st;
            opt.textContent = st.charAt(0).toUpperCase() + st.slice(1);
            select.appendChild(opt);
        });

        const silentBtn = document.createElement('button');
        silentBtn.id = 'silent-bulk-btn';
        silentBtn.textContent = 'Silent Update';
        Object.assign(silentBtn.style, {
            padding: '10px 20px',
            borderRadius: '6px',
            border: 'none',
            background: '#3b82f6',
            color: '#fff',
            cursor: 'pointer',
            fontWeight: 'bold',
            transition: '0.3s',
        });
        silentBtn.onmouseover = () => silentBtn.style.background = '#2563eb';
        silentBtn.onmouseout = () => silentBtn.style.background = '#3b82f6';

        silentBtn.addEventListener('click', async () => {
            const selectedStatus = select.value;
            const selectedRows = Array.from(document.querySelectorAll('.invoice-select:checked'));
            if (!selectedRows.length) return utils.showNotification('No invoices selected!', 'warning');
            utils.createOverlay();
            utils.logToOverlay(`🚀 Starting bulk update to "${selectedStatus}"...`);
            for (const cb of selectedRows) {
                const row = cb.closest('tr');
                const link = row.querySelector('a[data-href*="/edit-shipping/"]');
                if (!link) continue;
                const orderIdMatch = link.getAttribute('data-href').match(/\/edit-shipping\/(\d+)/);
                if (!orderIdMatch) continue;
                await utils.completelySilentUpdate(orderIdMatch[1], selectedStatus);
            }
            utils.logToOverlay('🎉 Bulk update completed!');
        });

        bulkWrapper.append(selectAll, selectAllLabel, counter, select, silentBtn);
        table.parentNode.insertBefore(bulkWrapper, table);
    }

    addBulkControls();

    // ===== 6. Add checkboxes + per-row Print/View/Shipping buttons =====
    function setupRows() {
        document.querySelectorAll('tr').forEach(row => {
            const btnGroup = row.querySelector('.btn-group');
            if (!btnGroup) return;

            // Checkbox
            if (!row.querySelector('.invoice-select')) {
                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.className = 'invoice-select';
                cb.style.marginRight = '6px';
                cb.title = 'Select invoice for bulk operations';
                cb.addEventListener('change', utils.updateCounter);
                btnGroup.parentNode.insertBefore(cb, btnGroup);
            }

            // Print button
            if (!btnGroup.querySelector('.direct-print-btn')) {
                const printLink = btnGroup.querySelector('a.print-invoice[data-href*="/print"]');
                if (printLink) {
                    const printBtn = document.createElement('button');
                    printBtn.className = 'direct-print-btn btn btn-outline-success btn-xs';
                    printBtn.title = 'Print Invoice';
                    printBtn.innerHTML = '<i class="fas fa-print"></i>';
                    printBtn.addEventListener('click', e => { 
                        e.preventDefault(); 
                        e.stopPropagation();
                        printLink.click(); 
                    });
                    const toggle = btnGroup.querySelector('button.dropdown-toggle');
                    if (toggle) btnGroup.insertBefore(printBtn, toggle);
                }
            }

            // View button
            if (!btnGroup.querySelector('.direct-view-btn')) {
                const viewLink = btnGroup.querySelector('a.btn-modal[data-container=".view_modal"]');
                if (viewLink) {
                    const viewBtn = document.createElement('button');
                    viewBtn.className = 'direct-view-btn btn btn-outline-info btn-xs';
                    viewBtn.title = 'View Invoice';
                    viewBtn.style.marginRight = '4px';
                    viewBtn.innerHTML = '<i class="fas fa-eye"></i>';
                    viewBtn.addEventListener('click', e => { 
                        e.preventDefault(); 
                        e.stopPropagation();
                        viewLink.click(); 
                    });
                    const toggle = btnGroup.querySelector('button.dropdown-toggle');
                    if (toggle) btnGroup.insertBefore(viewBtn, toggle);
                }
            }

            // Edit Shipping button
            if (!btnGroup.querySelector('.direct-shipping-btn')) {
                const shippingLink = btnGroup.querySelector('a[data-href*="/edit-shipping/"]');
                if (shippingLink) {
                    const shippingBtn = document.createElement('button');
                    shippingBtn.className = 'direct-shipping-btn btn btn-outline-warning btn-xs';
                    shippingBtn.title = 'Edit Shipping';
                    shippingBtn.style.marginRight = '4px';
                    shippingBtn.innerHTML = '<i class="fas fa-truck"></i>';
                    shippingBtn.addEventListener('click', e => { 
                        e.preventDefault(); 
                        e.stopPropagation();
                        shippingLink.click(); 
                    });
                    const toggle = btnGroup.querySelector('button.dropdown-toggle');
                    if (toggle) btnGroup.insertBefore(shippingBtn, toggle);
                }
            }
        });
        
        utils.updateCounter();
    }

    setupRows();

    // ===== 7. Observe dynamic rows =====
    window.invoiceObserver = new MutationObserver(mutations => {
        let addedRow = false;
        for (const m of mutations) {
            m.addedNodes.forEach(node => {
                if (node.nodeType === 1 && (node.tagName === 'TR' || node.querySelector('tr'))) {
                    addedRow = true;
                }
            });
        }
        if (addedRow) {
            setTimeout(setupRows, 100);
        }
    });
    
    window.invoiceObserver.observe(document.body, { 
        childList: true, 
        subtree: true 
    });

    // Add print style
    if (!document.getElementById("invoice-helper-style")) {
        const style = document.createElement("style");
        style.id = "invoice-helper-style";
        style.textContent = `
          @media print {
            .print-hide {
              display: none !important;
            }
          }
        `;
        document.head.appendChild(style);
    }

    // Add UI styles
    const style = document.createElement('style');
    style.textContent = `
        .invoice-select:checked + .btn-group {
            background-color: rgba(0, 123, 255, 0.1);
        }
        tr:hover .invoice-select {
            opacity: 1;
        }
        #invoice-btn-wrapper button:disabled {
            opacity: 0.6;
            cursor: not-allowed;
        }
        .direct-print-btn, .direct-view-btn, .direct-shipping-btn {
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 4px;
        }
        .dropdown-toggle {
            min-width: 34px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .btn-group {
            display: flex;
            align-items: center;
            gap: 5px;
            color: #20c997;
        }
        .btn-group button {
            border: 2px solid #20c997;
            border-radius: 6px;
            padding: 8px 16px;
            background-color: white;
            color: #20c997;
            cursor: pointer;
            transition: background 0.3s, color 0.3s;
        }
        .btn-group button:hover {
            background-color: #20c997;
            color: white;
        }
        .status-ordered {
            color: #17a2b8;
            font-weight: bold;
        }
        .status-packed {
            color: #fd7e14;
            font-weight: bold;
        }
        .status-shipped {
            color: #20c997;
            font-weight: bold;
        }
        .status-delivered {
            color: #28a745;
            font-weight: bold;
        }
        .status-cancelled {
            color: #dc3545;
            font-weight: bold;
        }
    `;
    document.head.appendChild(style);

})();

