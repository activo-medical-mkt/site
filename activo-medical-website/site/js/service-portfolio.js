const portfolioTrack = document.getElementById('portfolio-track');
const portfolioControls = document.querySelector('.portfolio-controls');
const portfolioButtons = [...portfolioControls.querySelectorAll('[data-portfolio-step]')];
const [firstProject, secondProject] = portfolioTrack.children;

function updatePortfolioControls() {
  const atStart = portfolioTrack.scrollLeft <= 1;
  const atEnd = portfolioTrack.scrollLeft + portfolioTrack.clientWidth >= portfolioTrack.scrollWidth - 1;
  for (const button of portfolioButtons) {
    button.disabled = Number(button.dataset.portfolioStep) < 0 ? atStart : atEnd;
  }
}

for (const button of portfolioButtons) {
  button.addEventListener('click', () => {
    const cardWidth = secondProject.getBoundingClientRect().left - firstProject.getBoundingClientRect().left;
    portfolioTrack.scrollBy({ left: cardWidth * Number(button.dataset.portfolioStep) });
  });
}

portfolioTrack.addEventListener('scroll', updatePortfolioControls, { passive: true });
window.addEventListener('resize', updatePortfolioControls);
updatePortfolioControls();
portfolioControls.hidden = false;
