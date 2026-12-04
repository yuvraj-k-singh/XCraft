const how_items = document.querySelectorAll(".how-item");

how_items.forEach(item =>{
    item.addEventListener('click', ()=>{
        const dropdown = item.querySelector(".dropdown");
        const answer = item.querySelector(".answer");

        dropdown.classList.toggle("active");
        answer.classList.toggle("active");
        item.classList.toggle("active");
    })
})

const menuToggle = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');

if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => {
        navLinks.classList.toggle('active');
    });

    navLinks.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => {
            navLinks.classList.remove('active');
        });
    });
}