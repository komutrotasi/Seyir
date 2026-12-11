/* Yönetim pencerelerinde klavye odağı ve mevcut kapatma eylemi. */
(() => {
    const pencereler = [...document.querySelectorAll('.modal-backdrop, .modal-overlay, #modal-quick-assign, #modal-add-zone, #modal-ders-atama, #modal-toplu-sinif')];
    const ogeler = 'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex]';
    const odaklanabilir = element => !element.disabled && element.tabIndex >= 0 &&
        element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
    const pencereOdaklari = pencere => [...pencere.querySelectorAll(ogeler)].filter(odaklanabilir);
    const acanlar = new WeakMap();
    let acikPencere = null;
    let oncekiAciklar = [];

    for (const pencere of pencereler) {
        pencere.setAttribute('role', 'dialog');
        pencere.setAttribute('aria-modal', 'true');
        pencere.tabIndex = -1;
        const baslik = pencere.querySelector('h2, h3, h4');
        if (baslik && !pencere.hasAttribute('aria-labelledby')) {
            if (!baslik.id) baslik.id = pencere.id + '-baslik';
            pencere.setAttribute('aria-labelledby', baslik.id);
        }
    }

    function odagiGuncelle() {
        const aciklar = pencereler.filter(pencere => {
            const stil = getComputedStyle(pencere);
            return pencere.getClientRects().length > 0 && stil.visibility !== 'hidden' && stil.pointerEvents !== 'none';
        });
        const yeniAcilan = aciklar.filter(pencere => !oncekiAciklar.includes(pencere)).at(-1);
        const yeni = yeniAcilan || (aciklar.includes(acikPencere) ? acikPencere : aciklar.at(-1)) || null;
        oncekiAciklar = aciklar;
        for (const pencere of pencereler) pencere.inert = !aciklar.includes(pencere);
        if (yeni === acikPencere) return;

        const onceki = acikPencere;
        acikPencere = yeni;
        if (onceki && !aciklar.includes(onceki)) {
            const acan = acanlar.get(onceki);
            const hedef = acan?.isConnected ? acan : (acan?.id && document.getElementById(acan.id));
            if (hedef && odaklanabilir(hedef)) hedef.focus();
        }
        if (yeni && !yeni.contains(document.activeElement)) {
            acanlar.set(yeni, document.activeElement);
            const odaklar = pencereOdaklari(yeni);
            const ilk = odaklar.find(element => element.matches('input, textarea, select')) || odaklar[0] || yeni;
            ilk.focus({preventScroll: true});
        }
    }

    const gozlemci = new MutationObserver(odagiGuncelle);
    for (const pencere of pencereler) gozlemci.observe(pencere, {attributes: true, attributeFilter: ['style', 'class', 'hidden']});
    document.addEventListener('keydown', event => {
        const pencere = acikPencere;
        if (!pencere || event.defaultPrevented) return;
        if (event.key === 'Escape') {
            const kapat = pencere.querySelector('[data-modal-dismiss]');
            if (kapat) {
                event.preventDefault();
                kapat.click();
            }
        } else if (event.key === 'Tab') {
            const odaklar = pencereOdaklari(pencere);
            const ilk = odaklar[0] || pencere;
            const son = odaklar.at(-1) || pencere;
            const yoldanCikti = !odaklar.includes(document.activeElement);
            if (yoldanCikti || document.activeElement === (event.shiftKey ? ilk : son)) {
                event.preventDefault();
                (event.shiftKey ? son : ilk).focus();
            }
        }
    });
    odagiGuncelle();
})();
