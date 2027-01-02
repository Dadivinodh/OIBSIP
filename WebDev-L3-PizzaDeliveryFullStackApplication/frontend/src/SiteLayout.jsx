import React from "react";

// Sections that can be moved up or down. The order always stacks, so nothing overlaps.
export const SECTIONS = { hero: ["Welcome banner", ".hero"], menu: ["Pizza menu", ".menu-section"], custom: ["Build your own pizza", ".custom-section"] };
export const ITEMS = {
  banner: ["20% OFF strip", ".promo-banner"], hero: ["Welcome banner", ".hero"], heroImage: ["3D Sheru in banner", ".hero .idol, .hero .hero-image"],
  search: ["Search box and filters", ".menu-section input[type=search], .category-filters"], custom: ["Build your own pizza", ".custom-section"],
  footer: ["Footer", ".site-footer"], dock: ["Bottom cart bar", ".bottom-order-dock"], buddy: ["Floating Sheru", ".buddy, .buddy-show"],
  controls: ["Hand / eye / voice button", ".air-toggle, .air-hide, .air-menu"]
};

export default function SiteLayout({ layout }) {
  const order = layout?.order?.filter((key) => SECTIONS[key]) || [];
  let css = "";
  if (order.length) {
    css += "main{display:flex;flex-direction:column}main>section{width:100%;box-sizing:border-box}";
    order.forEach((key, i) => { css += `main>${SECTIONS[key][1]}{order:${i}}`; });
  }
  Object.keys(ITEMS).forEach((key) => { if (layout?.hidden?.[key]) css += `${ITEMS[key][1]}{display:none!important}`; });
  if (layout?.compact !== false) {
    css += `@media(max-width:900px){
      .hero{min-height:0!important;padding:18px 16px!important;gap:10px!important}
      .hero h1{font-size:2rem!important;margin:6px 0!important}
      .hero .idol-model{height:220px!important;width:70vw!important}
      .hero img.hero-image{max-height:200px!important}
      .menu-section,.custom-section{padding:18px 10px!important}
      .section-heading{margin-bottom:10px!important}.section-heading h2{font-size:1.4rem!important}
      .pizza-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important}
      .pizza-card{padding:10px!important}.pizza-card h3{font-size:1rem!important}
      .pizza-card p{display:none}.pizza-image{height:110px!important;font-size:3.5rem!important}
      .pizza-card-bottom{flex-wrap:wrap;gap:6px}
    }`;
  }
  return <style>{css}</style>;
}
