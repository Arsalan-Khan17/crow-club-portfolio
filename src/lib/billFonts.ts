import { Holtwood_One_SC, IM_Fell_English, IM_Fell_English_SC, La_Belle_Aurore, Rye } from "next/font/google";

/**
 * The faces of a 19th-century wanted bill, for the short version (/brief) and
 * the tavern table (/table): a heavy wood-type slab for the shouting lines, a
 * Tuscan for names, and IM Fell, cut from the Fell types of the 1680s, for
 * the small print. Declared on <html> (the playbill uses them on every page)
 * but not preloaded: a face is fetched only when something on screen uses it.
 */
export const slab = Holtwood_One_SC({ subsets: ["latin"], weight: "400", variable: "--font-slab", preload: false });
export const tuscan = Rye({ subsets: ["latin"], weight: "400", variable: "--font-tuscan", preload: false });
export const fell = IM_Fell_English({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-fell", preload: false });
export const fellCaps = IM_Fell_English_SC({ subsets: ["latin"], weight: "400", variable: "--font-fell-sc", preload: false });
/** A hand, for what is written in ink on cloth (the tool roll's hidden pockets). */
export const hand = La_Belle_Aurore({ subsets: ["latin"], weight: "400", variable: "--font-hand", preload: false });

/** Class names that define the --font-* variables on an element. */
export const billFontVariables = `${slab.variable} ${tuscan.variable} ${fell.variable} ${fellCaps.variable} ${hand.variable}`;
