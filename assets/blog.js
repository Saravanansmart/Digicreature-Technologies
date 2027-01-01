// Category filter
const chips = document.querySelectorAll('.cat-chip');
const cards = document.querySelectorAll('.post-card');
chips.forEach(chip => {
    chip.addEventListener('click', () => {
        chips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        const cat = chip.dataset.cat;
        cards.forEach(card => {
            if (cat === 'all' || card.dataset.cats.includes(cat)) {
                card.style.display = '';
            } else {
                card.style.display = 'none';
            }
        });
    });
});
