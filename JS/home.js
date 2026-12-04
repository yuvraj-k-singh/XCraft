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