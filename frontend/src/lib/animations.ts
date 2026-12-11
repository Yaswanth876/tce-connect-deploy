/**
 * Centralized Framer Motion animation variants and utilities.
 * Import from here to keep animations consistent and avoid duplication.
 */

import type { Variants, Transition } from "framer-motion";

// ─── Timing ───────────────────────────────────────────────────────────────────

export const spring: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 30,
};

export const easeOut: Transition = {
  duration: 0.22,
  ease: [0.25, 0.1, 0.25, 1],
};

export const easeInOut: Transition = {
  duration: 0.28,
  ease: [0.4, 0, 0.2, 1],
};

// ─── Entrance Variants ────────────────────────────────────────────────────────

/** Fade in from slightly below */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: easeOut,
  },
};

/** Simple fade in */
export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: easeOut,
  },
};

/** Scale + fade in — great for cards and modals */
export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: easeOut,
  },
};

/** Slide in from the left */
export const slideInLeft: Variants = {
  hidden: { opacity: 0, x: -20 },
  visible: {
    opacity: 1,
    x: 0,
    transition: easeOut,
  },
};

/** Slide down from the top — for mobile menus / dropdowns */
export const slideDown: Variants = {
  hidden: { opacity: 0, y: -10, scaleY: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scaleY: 1,
    transition: easeOut,
  },
  exit: {
    opacity: 0,
    y: -8,
    scaleY: 0.96,
    transition: { duration: 0.16, ease: "easeIn" },
  },
};

/**
 * Stagger children on a container.
 * Pair with fadeUp / scaleIn on children.
 */
export const staggerContainer: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.05,
    },
  },
};

/** For lists where items appear one after another */
export const listItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.22, ease: [0.25, 0.1, 0.25, 1] },
  },
};

// ─── Interactive / Hover Variants ─────────────────────────────────────────────

/** Standard button press feedback */
export const buttonTapProps = {
  whileHover: { scale: 1.03 },
  whileTap: { scale: 0.96 },
  transition: { type: "spring", stiffness: 380, damping: 30 } as Transition,
};

/** Subtle card lift on hover */
export const cardHoverProps = {
  whileHover: { y: -3, boxShadow: "0 8px 30px -6px rgba(0,0,0,0.12)" },
  transition: { type: "spring", stiffness: 380, damping: 30 } as Transition,
};

/** Icon pop */
export const iconHoverProps = {
  whileHover: { scale: 1.18, rotate: 4 },
  whileTap: { scale: 0.9 },
  transition: { type: "spring", stiffness: 380, damping: 30 } as Transition,
};

// ─── Page Transition ──────────────────────────────────────────────────────────

export const pageTransition: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: [0.25, 0.1, 0.25, 1] },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: 0.18, ease: "easeIn" },
  },
};
