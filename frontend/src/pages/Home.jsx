import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence, useInView, useScroll, useTransform } from "framer-motion";
import { ArrowRight, Sparkles, Home as HomeIcon, Calendar, Heart, ShoppingBag, Star, Quote, ChevronLeft, ChevronRight } from "lucide-react";

import { ProductCard } from "@/components/ecommerce/ProductCard";
import { useAdmin } from "@/context/AdminContext";

import traditional from "@/assets/sarees/pt3.jfif";
import bridal from "@/assets/sarees/pt5.jfif";
import silk from "@/assets/sarees/silk.jfif";
import designer from "@/assets/sarees/kalm3.jfif";
import shopBg from "@/assets/sarees/Shop.jfif";
import banner from "@/assets/sarees/banner.jpg";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: "easeOut" } },
};

const stepCardVariants = {
  hidden: { opacity: 0, y: 28 },
  visible: (index) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.65,
      delay: index * 0.12,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

const FOUR_STEPS = [
  {
    num: "01",
    title: "Book",
    description: "Tell us your date, occasion and style on WhatsApp.",
    Icon: Calendar,
  },
  {
    num: "02",
    title: "We visit",
    description: "A curator arrives with a trunk of hand-picked sarees.",
    Icon: HomeIcon,
  },
  {
    num: "03",
    title: "Select",
    description: "Drape, try, photograph — take your time, no pressure.",
    Icon: Heart,
  },
  {
    num: "04",
    title: "Keep",
    description: "Pay only for the ones that came home to your wardrobe.",
    Icon: ShoppingBag,
  },
];

function BlurText({
  text = "",
  isActive = true,
  className = "",
  baseDelay = 0.35,
  stepDelay = 0.16,
  wordDuration = 0.75,
}) {
  const words = String(text).split(" ");
  const cascadeSpan = Math.max(0, 3.5 - baseDelay - wordDuration);
  const effectiveStep =
    words.length > 1 ? Math.min(stepDelay, cascadeSpan / (words.length - 1)) : 0;

  return (
    <span className={className}>
      {words.map((word, index) => (
        <React.Fragment key={`${word}-${index}`}>
          <motion.span
            initial={{ filter: "blur(10px)", opacity: 0, y: 10 }}
            animate={
              isActive
                ? {
                    filter: ["blur(10px)", "blur(4px)", "blur(0px)"],
                    opacity: [0, 0.65, 1],
                    y: [10, -2, 0],
                  }
                : { filter: "blur(10px)", opacity: 0, y: 10 }
            }
            transition={{
              duration: wordDuration,
              delay: isActive ? baseDelay + index * effectiveStep : 0,
              times: [0, 0.55, 1],
              ease: "easeOut",
            }}
            className="inline-block will-change-[transform,filter,opacity]"
          >
            {word}
          </motion.span>
          {index < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </span>
  );
}

function HomePage() {
  const { scrollYProgress } = useScroll();
  const y1 = useTransform(scrollYProgress, [0, 1], [0, -100]);
  const y2 = useTransform(scrollYProgress, [0, 1], [0, 100]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, 1.1]);

  const { products, heroImages, categories: CATEGORIES, offers, heroStats, reviews } = useAdmin();
  const [currentReviewIdx, setCurrentReviewIdx] = useState(0);
  const testimonialSectionRef = useRef(null);
  const isTestimonialInView = useInView(testimonialSectionRef, { once: true, amount: 0.25 });

  const nextReview = () => setCurrentReviewIdx((prev) => (prev + 1) % (reviews?.length || 1));
  const prevReview = () => setCurrentReviewIdx((prev) => (prev - 1 + (reviews?.length || 1)) % (reviews?.length || 1));

  const featuredProducts = products.filter(p => p.isFeatured).slice(0, 4);
  const newArrivals = products.filter(p => p.isNew).slice(0, 4);

  const legacyImages = [traditional, heroImages[1] || shopBg, heroImages[2] || banner];
  const [legacyImgIdx, setLegacyImgIdx] = useState(0);

  const [heroImgIdx, setHeroImgIdx] = useState(0);

  useEffect(() => {
    const legacyInterval = setInterval(() => {
      setLegacyImgIdx((prev) => (prev + 1) % legacyImages.length);
    }, 4000);

    const heroInterval = setInterval(() => {
      setHeroImgIdx((prev) => (prev + 1) % heroImages.length);
    }, 3500);

    return () => {
      clearInterval(legacyInterval);
      clearInterval(heroInterval);
    };
  }, []);

  return (
    <>
      {/* HERO */}
      <section className="relative min-h-[100vh] flex items-center overflow-hidden pt-28">
        <motion.div style={{ scale }} className="absolute inset-0">
          <img src={banner} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-br from-maroon-deep/85 via-primary/80 to-maroon-deep/90" />
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(circle at 30% 40%, oklch(0.78 0.14 82 / 0.5), transparent 50%)",
            }}
          />
        </motion.div>

        <div className="relative max-w-7xl mx-auto px-6 lg:px-10 pt-16 pb-24 grid lg:grid-cols-12 gap-12 items-center w-full z-10">
          <motion.div
            initial="hidden"
            animate="show"
            variants={{ show: { transition: { staggerChildren: 0.15 } } }}
            className="lg:col-span-6 text-primary-foreground"
          >
            <motion.div variants={fadeUp} className="flex items-center gap-3 mb-8">
              <span className="h-px w-12 bg-accent" />
              <span className="text-xs uppercase tracking-[0.4em] text-accent font-semibold">
                SINCE 2020 • HYDERABAD
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1, delay: 0.2 }}
              className="font-serif text-4xl md:text-6xl xl:text-7xl leading-[1.05] text-balance mb-6"
            >
              The saree <br />
              showroom that <br />
              <motion.span
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 1, delay: 0.8, type: "spring" }}
                className="font-script gold-text block mt-2 text-5xl md:text-7xl xl:text-8xl"
              >
                comes home.
              </motion.span>
            </motion.h1>

            <motion.p
              variants={fadeUp}
              className="max-w-xl text-lg text-primary-foreground/80 leading-relaxed font-serif italic mb-10"
            >
              Hand-picked pattu, soft silk, kalamkari and designer drapes — unfurled across your living room, chosen at your own pace, over a cup of chai.
            </motion.p>

            <motion.div variants={fadeUp} className="flex flex-wrap gap-4 mb-16">
              <Link
                to="/contact"
                className="group inline-flex items-center justify-center gap-3 px-8 py-4 bg-accent text-primary rounded-full text-xs uppercase tracking-[0.2em] shadow-luxe hover:bg-accent/90 transition font-bold"
              >
                BOOK HOME APPOINTMENT
                <ArrowRight size={16} className="group-hover:translate-x-1 transition" />
              </Link>
              <Link
                to="/collections"
                className="group inline-flex items-center justify-center gap-3 px-8 py-4 bg-transparent border border-accent text-accent rounded-full text-xs uppercase tracking-[0.2em] shadow-luxe hover:bg-accent/10 transition font-bold"
              >
                VIEW COLLECTIONS
              </Link>
            </motion.div>

            <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-8 md:gap-16">
              <div>
                <div className="font-serif text-2xl md:text-3xl text-accent mb-1">{heroStats?.sareesCurated || "500+"}</div>
                <div className="text-[9px] uppercase tracking-[0.2em] text-primary-foreground/60 font-semibold">SAREES CURATED</div>
              </div>
              <div>
                <div className="font-serif text-2xl md:text-3xl text-accent mb-1 flex items-center gap-1">{heroStats?.avgExperience || "5"}★</div>
                <div className="text-[9px] uppercase tracking-[0.2em] text-primary-foreground/60 font-semibold">AVG. EXPERIENCE</div>
              </div>
              <div>
                <div className="font-serif text-2xl md:text-3xl text-accent mb-1">{heroStats?.showroomTrips || "0"}</div>
                <div className="text-[9px] uppercase tracking-[0.2em] text-primary-foreground/60 font-semibold">SHOWROOM TRIPS</div>
              </div>
            </motion.div>
          </motion.div>

          {/* Dynamic Floating Image Stack */}
          <div className="hidden lg:block lg:col-span-6 relative h-[600px] perspective-1000">
            {heroImages.map((img, i) => {
              const pos = (i - heroImgIdx + heroImages.length) % heroImages.length;
              const isCenter = pos === 0;
              const isRight = pos === 1;

              return (
                <motion.div
                  key={i}
                  animate={{
                    x: isCenter ? "-50%" : isRight ? "20%" : "-120%",
                    y: isCenter ? 0 : isRight ? 40 : -40,
                    scale: isCenter ? 1 : 0.85,
                    rotate: isCenter ? 0 : isRight ? 6 : -6,
                    opacity: isCenter ? 1 : 0.6,
                    zIndex: isCenter ? 30 : 10,
                  }}
                  transition={{ duration: 0.8, ease: "easeInOut" }}
                  className="absolute top-12 left-1/2 w-64 h-[340px] rounded-sm overflow-hidden shadow-luxe border-4 border-gold border-solid origin-center"
                >
                  <div className={`absolute inset-0 bg-black/30 z-10 transition-opacity duration-1000 ${isCenter ? 'opacity-0' : 'opacity-100'}`} />
                  <img src={img} alt="Hero Saree" className="w-full h-full object-cover" />
                </motion.div>
              );
            })}
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5, duration: 1 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 text-accent/60 text-xs uppercase tracking-[0.4em] flex flex-col items-center gap-2"
        >
          Scroll to explore
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="w-px h-12 bg-accent/40"
          />
        </motion.div>
      </section>

      {/* MARQUEE STRIP */}
      <section className="py-6 gradient-royal text-primary-foreground border-y border-accent/30 overflow-hidden">
        <div className="flex gap-16 animate-[shimmer_30s_linear_infinite] whitespace-nowrap font-serif italic text-xl">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex gap-16 shrink-0">
              {CATEGORIES.map((t, j) => (
                <span key={j} className={j % 2 === 0 ? "text-accent" : ""}>
                  {t} ✦
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* OUR STORY / HOW IT WORKS */}
      <section className="py-16 lg:py-20 max-w-7xl mx-auto px-6 lg:px-10 overflow-hidden">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">

          {/* Images */}
          <div className="relative pl-6 lg:pl-8 w-11/12 md:w-4/5 lg:w-[85%] mx-auto lg:mx-0">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 1 }}
              className="relative rounded-sm overflow-hidden shadow-luxe"
            >
              <img src={traditional} alt="Our Story" className="w-full h-auto aspect-[3/4] object-cover" />

              <div className="absolute top-10 -left-6 lg:-left-12 pointer-events-none">
                <span className="font-script text-7xl lg:text-8xl text-gold/80 leading-none drop-shadow-md">est.<br />2020</span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 1, delay: 0.3 }}
              className="absolute -bottom-8 -right-4 lg:-right-8 w-2/3 max-w-[180px] lg:max-w-[200px] rounded-sm overflow-hidden border-[6px] border-background shadow-luxe z-10"
            >
              <img src={bridal} alt="Happy Bride" className="w-full h-auto aspect-square object-cover" />
            </motion.div>
          </div>

          {/* Content */}
          <div className="pt-16 lg:pt-0">
            <div className="text-xs uppercase tracking-[0.4em] text-gold-deep mb-6 flex items-center gap-4">
              <span className="w-6 h-px bg-gold-deep"></span> OUR STORY
            </div>

            <h2 className="font-serif text-4xl md:text-5xl lg:text-6xl text-primary mb-8 leading-[1.1]">
              Tradition, woven into <em className="font-script gold-text not-italic">every visit.</em>
            </h2>

            <p className="text-foreground/80 text-lg leading-relaxed mb-10">
              For six years, Alankrita (Annamma Traders) has been a quiet rebellion against crowded showrooms and fluorescent lights. We bring a hand-picked trunk of pattu, silk and designer sarees to your home — and stay until the right one finds you.
            </p>

            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-8">
              <div className="flex gap-4 items-start">
                <div className="w-10 h-10 rounded-full border border-gold flex items-center justify-center text-gold shrink-0">
                  <HomeIcon size={18} />
                </div>
                <div>
                  <h4 className="font-serif text-lg text-primary mb-1">Home doorstep</h4>
                  <p className="text-sm text-foreground/60 leading-relaxed">We come to you, anywhere in Hyderabad.</p>
                </div>
              </div>

              <div className="flex gap-4 items-start">
                <div className="w-10 h-10 rounded-full border border-gold flex items-center justify-center text-gold shrink-0">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h4 className="font-serif text-lg text-primary mb-1">Hand-curated</h4>
                  <p className="text-sm text-foreground/60 leading-relaxed">Each saree vetted for craft and drape.</p>
                </div>
              </div>

              <div className="flex gap-4 items-start">
                <div className="w-10 h-10 rounded-full border border-gold flex items-center justify-center text-gold shrink-0">
                  <Heart size={18} />
                </div>
                <div>
                  <h4 className="font-serif text-lg text-primary mb-1">Unhurried</h4>
                  <p className="text-sm text-foreground/60 leading-relaxed">Try as many as you like, judgement-free.</p>
                </div>
              </div>

              <div className="flex gap-4 items-start">
                <div className="w-10 h-10 rounded-full border border-gold flex items-center justify-center text-gold shrink-0">
                  <ShoppingBag size={18} />
                </div>
                <div>
                  <h4 className="font-serif text-lg text-primary mb-1">Pay only for kept</h4>
                  <p className="text-sm text-foreground/60 leading-relaxed">No pressure, no obligation.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      {/* FOUR STEPS SECTION */}
      <section className="relative py-16 lg:py-20 bg-[#5a0c10] overflow-hidden text-white">
        <div className="absolute inset-0 z-0">
          <img src={shopBg} alt="Background" className="w-full h-full object-cover opacity-20 mix-blend-multiply grayscale" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10">
          <div className="flex flex-col items-center text-center mb-12 lg:mb-16">
            <Sparkles size={20} className="text-gold mb-6" />
            <h2 className="font-serif text-4xl md:text-5xl lg:text-6xl text-white">
              A showroom in four <em className="font-script gold-text not-italic block mt-2 lg:inline lg:mt-0">gentle steps.</em>
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-8 items-stretch">
            {FOUR_STEPS.map(({ num, title, description, Icon }, index) => (
              <motion.div
                key={num}
                custom={index}
                variants={stepCardVariants}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.2 }}
                whileHover={{ y: -8 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="relative isolate flex flex-col items-center text-center h-full pt-12 pb-6 px-3 sm:pt-14 sm:pb-7 sm:px-5 lg:pt-16 lg:pb-8 lg:px-6 group"
              >
                {/* Scalloped Royal Arch Shape & Antique Gold Border */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 180 280"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 w-full h-full -z-10 overflow-visible transition-[filter] duration-300 group-hover:drop-shadow-[0_10px_22px_rgba(212,175,55,0.32)]"
                >
                  <path
                    d="M2 278V90 Q2 72 16 67 Q-2 49 22 40 Q12 19 39 22 Q40 0 64 14 Q90 -12 116 14 Q140 0 141 22 Q168 19 158 40 Q182 49 164 67 Q178 72 178 90 V278Z"
                    className="fill-[#470a0f] stroke-[#bd9455] group-hover:fill-[#560f15] group-hover:stroke-[#e8c67c] transition-colors duration-300"
                    strokeWidth="1.25"
                    vectorEffect="non-scaling-stroke"
                  />
                  {/* Subtle inner zari hairline arch */}
                  <path
                    d="M8 272V93 Q8 77 21 72 Q6 56 27 48 Q19 29 43 32 Q45 12 67 24 Q90 1 113 24 Q135 12 137 32 Q161 29 153 48 Q174 56 159 72 Q172 77 172 93 V272Z"
                    fill="none"
                    className="stroke-[#bd9455]/25 group-hover:stroke-[#e8c67c]/45 transition-colors duration-300"
                    strokeWidth="0.75"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>

                {/* Step Icon */}
                <div className="w-16 h-16 rounded-full border border-gold/40 group-hover:border-gold/80 flex items-center justify-center mb-4 sm:mb-5 text-gold bg-black/20 group-hover:scale-110 transition-all duration-300 shrink-0">
                  <Icon size={24} />
                </div>

                {/* Subtle Saree-Embroidery Floral Butti Motif */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 36 14"
                  className="w-7 h-3 mb-3 text-gold/60 group-hover:text-gold/85 transition-colors duration-300 shrink-0"
                  fill="none"
                >
                  <path
                    d="M18 1.5C19.6 4.2 21.8 5.2 24.5 5.2C21.8 6.4 20.1 8.4 18 12.5C15.9 8.4 14.2 6.4 11.5 5.2C14.2 5.2 16.4 4.2 18 1.5Z"
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeLinejoin="round"
                  />
                  <circle cx="6.5" cy="7" r="1" fill="currentColor" />
                  <circle cx="29.5" cy="7" r="1" fill="currentColor" />
                  <path d="M9.5 7H12M24 7H26.5" stroke="currentColor" strokeWidth="0.8" strokeLinecap="round" />
                </svg>

                <h4 className="font-serif text-white text-2xl mb-3 sm:mb-4 flex items-center justify-center gap-2 sm:gap-3 w-full">
                  <span className="text-gold/60 text-base font-light font-sans tracking-widest">{num}</span> {title}
                </h4>

                <p className="text-white/70 text-sm leading-relaxed mb-4 sm:mb-5">
                  {description}
                </p>

                {/* Bottom Embroidered Zari Border Flourish */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 80 12"
                  className="w-16 h-2.5 mt-auto text-gold/55 group-hover:text-gold/85 transition-colors duration-300 shrink-0"
                  fill="none"
                >
                  <path d="M4 6H29M51 6H76" stroke="currentColor" strokeWidth="0.8" strokeLinecap="round" />
                  <path
                    d="M40 2L44 6L40 10L36 6L40 2Z"
                    stroke="currentColor"
                    strokeWidth="0.9"
                    strokeLinejoin="round"
                  />
                  <circle cx="32.5" cy="6" r="1" fill="currentColor" />
                  <circle cx="47.5" cy="6" r="1" fill="currentColor" />
                </svg>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* NEW ARRIVALS */}
      <section className="max-w-7xl mx-auto px-6 lg:px-10 py-28 bg-background">
        <div className="flex items-end justify-between mb-16 flex-wrap gap-6">
          <div>
            <div className="text-xs uppercase tracking-[0.4em] text-gold-deep mb-4">
              — Fresh from the Loom
            </div>
            <h2 className="font-serif text-5xl md:text-6xl text-primary max-w-2xl">
              New <em className="font-script gold-text not-italic">Arrivals.</em>
            </h2>
          </div>
          <Link
            to="/collections"
            className="inline-flex items-center gap-2 text-sm uppercase tracking-[0.2em] text-primary border-b border-gold pb-1 hover:gap-3 transition-all"
          >
            Shop All <ArrowRight size={14} />
          </Link>
        </div>

        <div className="flex overflow-x-auto lg:grid lg:grid-cols-4 gap-4 lg:gap-6 pb-6 hide-scrollbar snap-x snap-mandatory -mx-6 px-6 lg:mx-0 lg:px-0">
          {newArrivals.map((product, index) => (
            <div key={product.id} className="w-[160px] sm:w-[280px] lg:w-auto flex-shrink-0 lg:flex-shrink snap-start">
              <ProductCard product={product} index={index} />
            </div>
          ))}
        </div>
      </section>

      {/* EXQUISITE JEWELLERY */}
      <section className="max-w-7xl mx-auto px-6 lg:px-10 py-16 bg-background">
        <div className="flex items-end justify-between mb-16 flex-wrap gap-6">
          <div>
            <div className="text-xs uppercase tracking-[0.4em] text-gold-deep mb-4">
              — Timeless Adornments
            </div>
            <h2 className="font-serif text-5xl md:text-6xl text-primary max-w-2xl">
              Exquisite <em className="font-script gold-text not-italic">Jewellery.</em>
            </h2>
          </div>
          <Link
            to="/collections"
            className="inline-flex items-center gap-2 text-sm uppercase tracking-[0.2em] text-primary border-b border-gold pb-1 hover:gap-3 transition-all"
          >
            Explore Collection <ArrowRight size={14} />
          </Link>
        </div>

        <div className="flex overflow-x-auto lg:grid lg:grid-cols-4 gap-4 lg:gap-6 pb-6 hide-scrollbar snap-x snap-mandatory -mx-6 px-6 lg:mx-0 lg:px-0">
          {products.filter(p => p.category === "Jewellery").slice(0, 4).map((product, index) => (
            <div key={product.id} className="w-[160px] sm:w-[280px] lg:w-auto flex-shrink-0 lg:flex-shrink snap-start">
              <ProductCard product={product} index={index} />
            </div>
          ))}
        </div>
      </section>

      {/* COMBINED OFFERS SECTION */}
      {offers && offers.filter(o => o.isActive).length > 0 && (
        <section className="max-w-7xl mx-auto px-6 lg:px-10 py-16 bg-background">
          <div className="text-center mb-12">
            <div className="text-xs uppercase tracking-[0.4em] text-gold-deep mb-4">Limited Time</div>
            <h2 className="font-serif text-4xl md:text-5xl text-primary">Exclusive <em className="font-script gold-text not-italic">Offers</em></h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {offers.filter(o => o.isActive).map((offer) => (
              <div key={offer.id} className="group relative overflow-hidden rounded-lg aspect-[16/9] md:aspect-[3/2] flex flex-col justify-end p-8 shadow-sm">
                <img src={offer.image} alt={offer.title} className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-700" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />

                <div className="relative z-10 text-white">
                  <h3 className="font-serif text-2xl md:text-3xl mb-2 text-gold">{offer.title}</h3>
                  <p className="font-light text-sm md:text-base opacity-90 max-w-sm mb-6">{offer.description}</p>
                  <Link to="/collections" className="inline-flex items-center gap-2 px-6 py-3 bg-white text-primary text-xs uppercase tracking-widest font-bold rounded-sm hover:bg-gold transition-colors">
                    Shop Now <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* UNIQUE CRAFT SECTION */}
      <section className="relative py-16 md:py-20 overflow-hidden bg-primary text-primary-foreground">
        <div className="max-w-screen-2xl mx-auto px-6 lg:px-10 grid lg:grid-cols-2 gap-12 md:gap-16 items-center">
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="relative h-[300px] md:h-[450px] lg:aspect-[4/3] w-full overflow-hidden rounded-sm bg-maroon-deep"
          >
            {legacyImages.map((img, idx) => (
              <img
                key={idx}
                src={img}
                alt="Craftsmanship"
                className={`absolute inset-0 w-full h-full object-contain mix-blend-luminosity transition-opacity duration-1000 ${idx === legacyImgIdx ? "opacity-80" : "opacity-0"
                  }`}
              />
            ))}
            <div className="absolute inset-0 bg-gradient-to-t from-primary/90 via-transparent to-transparent z-10" />
            <div className="absolute bottom-6 left-6 right-6 z-20">
              <div className="text-gold font-serif italic text-xl md:text-2xl mb-1">"Every thread tells a story of heritage."</div>
              <div className="text-[10px] md:text-xs uppercase tracking-widest text-primary-foreground/70">— Master Weavers</div>
            </div>

            {/* Carousel Indicators */}
            <div className="absolute top-4 right-4 flex gap-2 z-20">
              {legacyImages.map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1 rounded-full transition-all duration-500 ${idx === legacyImgIdx ? 'w-6 bg-gold' : 'w-2 bg-white/30'}`}
                />
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2 }}
          >
            <div className="text-xs uppercase tracking-[0.4em] text-gold mb-6">Our Legacy</div>
            <h2 className="font-serif text-4xl md:text-6xl mb-8 leading-[1.1]">Preserving the <em className="font-script text-gold not-italic">authentic art</em> of Indian weaving.</h2>
            <p className="text-primary-foreground/70 leading-relaxed mb-8 text-lg">
              For over three generations, Alankrita has collaborated directly with master artisans across India. We believe in ethical sourcing, sustaining traditional handloom techniques, and bringing you sarees that aren't just garments, but heirloom pieces of art.
            </p>
            <Link to="/about" className="inline-flex items-center gap-3 px-8 py-4 border border-gold text-gold hover:bg-gold hover:text-primary transition uppercase tracking-widest text-sm font-semibold rounded-sm">
              Discover Our Story
            </Link>
          </motion.div>
        </div>
      </section>

      {/* FEATURED SAREES */}
      <section className="max-w-7xl mx-auto px-6 lg:px-10 py-28 bg-accent/5">
        <div className="flex items-end justify-between mb-16 flex-wrap gap-6">
          <div>
            <div className="text-xs uppercase tracking-[0.4em] text-gold-deep mb-4">
              — Editor's Pick
            </div>
            <h2 className="font-serif text-5xl md:text-6xl text-primary max-w-2xl">
              Featured <em className="font-script gold-text not-italic">Masterpieces.</em>
            </h2>
          </div>
        </div>



        <div className="flex overflow-x-auto lg:grid lg:grid-cols-4 gap-4 lg:gap-6 pb-6 hide-scrollbar snap-x snap-mandatory -mx-6 px-6 lg:mx-0 lg:px-0 mt-10">
          {featuredProducts.map((product, index) => (
            <div key={product.id} className="w-[160px] sm:w-[280px] lg:w-auto flex-shrink-0 lg:flex-shrink snap-start">
              <ProductCard product={product} index={index} />
            </div>
          ))}
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="py-20 lg:py-28 bg-maroon-deep text-primary-foreground overflow-hidden relative">
        <div className="absolute top-0 left-0 w-full h-full bg-black/10 pointer-events-none" />
        <div className="max-w-4xl mx-auto px-6 lg:px-10 relative z-10">
          <div className="text-center mb-12">
            <div className="flex items-center justify-center gap-3 mb-4">
              <span className="w-8 md:w-12 h-px bg-gold"></span>
              <span className="text-xs uppercase tracking-[0.4em] text-gold">Words of Love</span>
              <span className="w-8 md:w-12 h-px bg-gold"></span>
            </div>
            <h2 className="font-serif text-4xl md:text-5xl lg:text-6xl">Our <em className="font-script text-gold not-italic">Brides & Patrons</em></h2>
          </div>

          {reviews && reviews.length > 0 && (
            <div ref={testimonialSectionRef} className="relative max-w-2xl mx-auto">
              {/* Fixed Ornate Golden Rod & Top Silk Sleeve */}
              <svg
                aria-hidden="true"
                viewBox="0 0 760 44"
                className="w-full h-auto relative z-20 block drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
              >
                <defs>
                  <linearGradient id="testimonialRodGold" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#9e6d1c" />
                    <stop offset="28%" stopColor="#f6dc88" />
                    <stop offset="52%" stopColor="#d6a23e" />
                    <stop offset="82%" stopColor="#8d5e13" />
                    <stop offset="100%" stopColor="#5e3c09" />
                  </linearGradient>
                  <radialGradient id="testimonialFinialBall" cx="38%" cy="32%" r="68%">
                    <stop offset="0%" stopColor="#fff2b8" />
                    <stop offset="45%" stopColor="#dca942" />
                    <stop offset="100%" stopColor="#7a4e0b" />
                  </radialGradient>
                  <linearGradient id="testimonialRodSleeve" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4c0308" />
                    <stop offset="25%" stopColor="#9d131d" />
                    <stop offset="52%" stopColor="#b91c28" />
                    <stop offset="80%" stopColor="#6e070e" />
                    <stop offset="100%" stopColor="#350205" />
                  </linearGradient>
                </defs>

                {/* Exposed Golden Shaft */}
                <rect x="44" y="16" width="672" height="10" rx="2" fill="url(#testimonialRodGold)" />

                {/* Left Finial */}
                <path d="M4 21 L22 14 L25 21 L22 28 Z" fill="url(#testimonialRodGold)" />
                <rect x="24" y="16.5" width="3" height="9" rx="1" fill="url(#testimonialRodGold)" />
                <circle cx="34" cy="21" r="7.5" fill="url(#testimonialFinialBall)" />
                <rect x="42" y="14" width="3.5" height="14" rx="1.5" fill="url(#testimonialRodGold)" />
                <rect x="46.5" y="15.5" width="2.5" height="11" rx="1" fill="url(#testimonialRodGold)" />

                {/* Right Finial */}
                <path d="M756 21 L738 14 L735 21 L738 28 Z" fill="url(#testimonialRodGold)" />
                <rect x="733" y="16.5" width="3" height="9" rx="1" fill="url(#testimonialRodGold)" />
                <circle cx="726" cy="21" r="7.5" fill="url(#testimonialFinialBall)" />
                <rect x="714.5" y="14" width="3.5" height="14" rx="1.5" fill="url(#testimonialRodGold)" />
                <rect x="711" y="15.5" width="2.5" height="11" rx="1" fill="url(#testimonialRodGold)" />

                {/* Silk Sleeve Wrapped Around Rod */}
                <rect x="64" y="10" width="632" height="22" rx="4" fill="url(#testimonialRodSleeve)" />
                <rect x="64" y="31" width="632" height="5" fill="#1d0103" opacity="0.55" />
                {/* Sleeve End Piping Bands */}
                <rect x="72" y="10.5" width="2.5" height="21" fill="#e8cf95" opacity="0.85" />
                <rect x="685.5" y="10.5" width="2.5" height="21" fill="#e8cf95" opacity="0.85" />
              </svg>

              {/* Unfolding Royal Red Silk Cloth Banner */}
              <div className="w-[83.16%] mx-auto -mt-[2.1%] relative z-10">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentReviewIdx}
                    initial={{ clipPath: "inset(0% 0% 100% 0%)" }}
                    animate={
                      isTestimonialInView
                        ? { clipPath: "inset(0% 0% 0% 0%)" }
                        : { clipPath: "inset(0% 0% 100% 0%)" }
                    }
                    exit={{
                      clipPath: "inset(0% 0% 100% 0%)",
                      transition: { duration: 1.2, ease: [0.65, 0, 0.35, 1] },
                    }}
                    transition={{ duration: 3.5, ease: [0.25, 0.65, 0.35, 1] }}
                    className="relative flex flex-col overflow-hidden drop-shadow-[0_24px_45px_rgba(0,0,0,0.55)] will-change-[clip-path]"
                  >
                    {/* Upper & Main Silk Body */}
                    <div
                      className="relative w-full pt-10 sm:pt-12 pb-4 sm:pb-6 px-7 sm:px-12 md:px-16 flex flex-col items-center text-center"
                      style={{
                        background:
                          "radial-gradient(ellipse at 50% 42%, rgba(164, 20, 30, 0.42) 0%, rgba(110, 8, 15, 0) 70%), linear-gradient(180deg, #3c0307 0%, #6b080f 9%, #7d0d16 48%, #67070e 100%)",
                      }}
                    >
                      {/* Top Shadow Cast by Rod Sleeve */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-black/55 to-transparent"
                      />

                      {/* Subtle Side Silk Drape Shading */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-0 w-6 sm:w-10 bg-gradient-to-r from-black/35 to-transparent"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-6 sm:w-10 bg-gradient-to-l from-black/35 to-transparent"
                      />

                      {/* Left & Right Golden Side Borders */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-[2%] w-[1.5px]"
                        style={{
                          background: "linear-gradient(180deg, #8c5f14 0%, #ecc76e 35%, #c9963b 75%, #d9ad4e 100%)",
                        }}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-[2%] w-[1.5px]"
                        style={{
                          background: "linear-gradient(180deg, #8c5f14 0%, #ecc76e 35%, #c9963b 75%, #d9ad4e 100%)",
                        }}
                      />

                      {/* Quote Icon */}
                      <motion.div
                        initial={{ filter: "blur(8px)", opacity: 0, y: 8 }}
                        animate={
                          isTestimonialInView
                            ? { filter: "blur(0px)", opacity: 1, y: 0 }
                            : { filter: "blur(8px)", opacity: 0, y: 8 }
                        }
                        transition={{ duration: 0.7, delay: isTestimonialInView ? 0.2 : 0, ease: "easeOut" }}
                      >
                        <Quote className="w-10 h-10 text-gold/20 mb-4" />
                      </motion.div>

                      {/* Star Rating */}
                      <motion.div
                        initial={{ filter: "blur(8px)", opacity: 0, y: 8 }}
                        animate={
                          isTestimonialInView
                            ? { filter: "blur(0px)", opacity: 1, y: 0 }
                            : { filter: "blur(8px)", opacity: 0, y: 8 }
                        }
                        transition={{ duration: 0.7, delay: isTestimonialInView ? 0.3 : 0, ease: "easeOut" }}
                        className="flex gap-1 mb-4"
                      >
                        {Array.from({ length: reviews[currentReviewIdx].rating || 5 }).map((_, s) => (
                          <Star key={s} size={14} className="fill-gold text-gold" />
                        ))}
                      </motion.div>

                      {/* Testimonial Text — Word-by-Word Blur Text Animation */}
                      <p className="font-serif text-base lg:text-lg leading-relaxed text-white/90 italic mb-6 max-w-lg">
                        <BlurText
                          text={`"${reviews[currentReviewIdx].content}"`}
                          isActive={isTestimonialInView}
                          baseDelay={0.35}
                          stepDelay={0.16}
                          wordDuration={0.75}
                        />
                      </p>

                      {/* Customer Name & Location */}
                      <motion.div
                        initial={{ filter: "blur(8px)", opacity: 0, y: 10 }}
                        animate={
                          isTestimonialInView
                            ? { filter: "blur(0px)", opacity: 1, y: 0 }
                            : { filter: "blur(8px)", opacity: 0, y: 10 }
                        }
                        transition={{ duration: 1.0, delay: isTestimonialInView ? 2.4 : 0, ease: "easeOut" }}
                        className="mt-auto border-t border-white/10 pt-4 w-full max-w-md"
                      >
                        <div className="text-sm font-semibold tracking-widest uppercase text-gold">
                          {reviews[currentReviewIdx].name}
                        </div>
                        <div className="text-[10px] text-white/50 tracking-[0.2em] uppercase mt-1">
                          {reviews[currentReviewIdx].location}
                        </div>
                      </motion.div>
                    </div>

                    {/* Curved Bottom Royal Skirt & Antique-Gold Floral Embroidery */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 600 138"
                      className="w-full h-auto block -mt-px pointer-events-none"
                    >
                      <defs>
                        <linearGradient id="testimonialSkirtSilk" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#67070e" />
                          <stop offset="55%" stopColor="#58050b" />
                          <stop offset="100%" stopColor="#430308" />
                        </linearGradient>
                        <linearGradient id="testimonialEmbroideryGold" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#f6dc88" />
                          <stop offset="50%" stopColor="#d49e3c" />
                          <stop offset="100%" stopColor="#9c6a19" />
                        </linearGradient>
                        <clipPath id="testimonialSkirtClip">
                          <path d="M0 0 H600 V82 C540 72, 480 68, 415 95 C365 116, 325 127, 300 128 C275 127, 235 116, 185 95 C120 68, 60 72, 0 82 Z" />
                        </clipPath>
                        {/* Left Corner & Trailing Floral Scroll Motif */}
                        <g id="testimonialCornerFloral">
                          <path
                            d="M24 72 C22 54, 28 38, 42 30 C36 42, 36 56, 46 66 C38 66, 31 69, 24 72 Z"
                            fill="url(#testimonialEmbroideryGold)"
                          />
                          <path
                            d="M24 70 C18 52, 20 32, 34 20 C27 32, 26 48, 32 62"
                            fill="none"
                            stroke="url(#testimonialEmbroideryGold)"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                          />
                          <path
                            d="M34 20 C39 14, 48 14, 51 21 C53 26, 47 31, 43 27 C40 24, 43 20, 46 21"
                            fill="none"
                            stroke="url(#testimonialEmbroideryGold)"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                          <path
                            d="M36 58 C44 43, 58 34, 72 34 C60 44, 52 54, 48 66 Z"
                            fill="url(#testimonialEmbroideryGold)"
                            opacity="0.92"
                          />
                          <path
                            d="M46 65 C60 52, 78 46, 95 50 C80 57, 68 64, 58 70 Z"
                            fill="url(#testimonialEmbroideryGold)"
                            opacity="0.88"
                          />
                          <path
                            d="M72 34 C82 32, 89 37, 86 44 C83 49, 75 46, 77 41"
                            fill="none"
                            stroke="url(#testimonialEmbroideryGold)"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                          <path
                            d="M66 68 C88 64, 114 68, 136 78 C154 86, 174 92, 198 96"
                            fill="none"
                            stroke="url(#testimonialEmbroideryGold)"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                          <path
                            d="M112 70 C122 60, 134 60, 140 68 C130 68, 122 71, 118 75 Z"
                            fill="url(#testimonialEmbroideryGold)"
                          />
                          <path
                            d="M148 80 C158 71, 171 72, 177 81 C167 80, 159 82, 154 86 Z"
                            fill="url(#testimonialEmbroideryGold)"
                          />
                          <circle cx="56" cy="28" r="2" fill="#f6dc88" />
                          <circle cx="98" cy="58" r="1.8" fill="#f6dc88" />
                          <circle cx="132" cy="80" r="1.6" fill="#f6dc88" />
                          <circle cx="182" cy="88" r="1.6" fill="#f6dc88" />
                        </g>
                      </defs>

                      {/* Royal Red Silk Bottom Fill */}
                      <path
                        d="M0 0 H600 V82 C540 72, 480 68, 415 95 C365 116, 325 127, 300 128 C275 127, 235 116, 185 95 C120 68, 60 72, 0 82 Z"
                        fill="url(#testimonialSkirtSilk)"
                      />

                      <g clipPath="url(#testimonialSkirtClip)">
                        {/* Side Shading Continuation */}
                        <rect x="0" y="0" width="36" height="135" fill="#000" opacity="0.22" />
                        <rect x="564" y="0" width="36" height="135" fill="#000" opacity="0.22" />

                        {/* Vertical Golden Side Borders Meeting Curved Bottom */}
                        <line x1="12" y1="0" x2="12" y2="82" stroke="url(#testimonialEmbroideryGold)" strokeWidth="1.6" />
                        <line x1="588" y1="0" x2="588" y2="82" stroke="url(#testimonialEmbroideryGold)" strokeWidth="1.6" />

                        {/* Inner Delicate Gold Border Following Curved Bottom */}
                        <path
                          d="M12 78 C66 68, 124 66, 188 92 C236 112, 275 122, 300 123 C325 122, 364 112, 412 92 C476 66, 534 68, 588 78"
                          fill="none"
                          stroke="url(#testimonialEmbroideryGold)"
                          strokeWidth="1.2"
                          opacity="0.7"
                        />

                        {/* Left & Right Corner Floral Embroidery */}
                        <use href="#testimonialCornerFloral" />
                        <g transform="translate(600, 0) scale(-1, 1)">
                          <use href="#testimonialCornerFloral" />
                        </g>

                        {/* Center Royal Floral Crest Embroidery */}
                        <g>
                          {/* Central Crown Petal */}
                          <path
                            d="M300 54 C308 68, 311 82, 300 94 C289 82, 292 68, 300 54 Z"
                            fill="url(#testimonialEmbroideryGold)"
                          />
                          {/* Inner Symmetric Leaves */}
                          <path
                            d="M298 92 C282 84, 274 70, 279 58 C286 68, 291 79, 298 92 Z"
                            fill="url(#testimonialEmbroideryGold)"
                            opacity="0.95"
                          />
                          <path
                            d="M302 92 C318 84, 326 70, 321 58 C314 68, 309 79, 302 92 Z"
                            fill="url(#testimonialEmbroideryGold)"
                            opacity="0.95"
                          />
                          {/* Outer Sweeping Acanthus Petals */}
                          <path
                            d="M294 98 C272 95, 254 83, 248 68 C261 75, 276 84, 294 98 Z"
                            fill="url(#testimonialEmbroideryGold)"
                            opacity="0.9"
                          />
                          <path
                            d="M306 98 C328 95, 346 83, 352 68 C339 75, 324 84, 306 98 Z"
                            fill="url(#testimonialEmbroideryGold)"
                            opacity="0.9"
                          />
                          {/* Lower Symmetric Scroll Tendrils */}
                          <path
                            d="M295 104 C272 110, 244 106, 224 94 C214 88, 206 93, 212 100 C216 105, 224 102, 221 97"
                            fill="none"
                            stroke="url(#testimonialEmbroideryGold)"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                          />
                          <path
                            d="M305 104 C328 110, 356 106, 376 94 C386 88, 394 93, 388 100 C384 105, 376 102, 379 97"
                            fill="none"
                            stroke="url(#testimonialEmbroideryGold)"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                          />
                          {/* Center Base Lotus Finial */}
                          <path
                            d="M300 96 L306 104 L300 114 L294 104 Z"
                            fill="#f6dc88"
                          />
                          <circle cx="268" cy="64" r="2" fill="#f6dc88" />
                          <circle cx="332" cy="64" r="2" fill="#f6dc88" />
                          <circle cx="300" cy="48" r="2.2" fill="#f6dc88" />
                          <circle cx="238" cy="86" r="1.7" fill="#f6dc88" />
                          <circle cx="362" cy="86" r="1.7" fill="#f6dc88" />
                        </g>

                        {/* Thick Woven Golden Curved Bottom Edge */}
                        <path
                          d="M-2 82 C60 72, 120 68, 185 95 C235 116, 275 127, 300 128 C325 127, 365 116, 415 95 C480 68, 540 72, 602 82"
                          fill="none"
                          stroke="url(#testimonialEmbroideryGold)"
                          strokeWidth="7"
                          strokeLinecap="round"
                        />
                      </g>
                    </svg>

                    {/* Subtle Silk Roll Highlight Line Moving Downward During Unfold */}
                    <motion.div
                      aria-hidden="true"
                      initial={{ top: "0%", opacity: 0.85 }}
                      animate={
                        isTestimonialInView
                          ? { top: "100%", opacity: [0.85, 0.55, 0] }
                          : { top: "0%", opacity: 0 }
                      }
                      exit={{
                        top: "0%",
                        opacity: [0, 0.7, 0.85],
                        transition: { duration: 1.2, ease: [0.65, 0, 0.35, 1] },
                      }}
                      transition={{ duration: 3.5, times: [0, 0.85, 1], ease: [0.25, 0.65, 0.35, 1] }}
                      className="pointer-events-none absolute inset-x-0 h-5 -translate-y-full z-20"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(255,215,140,0) 0%, rgba(255,220,160,0.18) 55%, rgba(0,0,0,0.45) 100%)",
                      }}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Carousel Controls */}
              <div className="flex justify-center gap-4 mt-8">
                <button
                  onClick={prevReview}
                  aria-label="Previous testimonial"
                  className="p-3 rounded-full border border-gold/30 text-gold hover:bg-gold hover:text-maroon-deep transition-colors"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  onClick={nextReview}
                  aria-label="Next testimonial"
                  className="p-3 rounded-full border border-gold/30 text-gold hover:bg-gold hover:text-maroon-deep transition-colors"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-5xl mx-auto px-6 lg:px-10 py-28 text-center border-t border-border">
        <h2 className="font-serif text-5xl md:text-6xl text-primary leading-tight">
          Your next saree is waiting <em className="font-script gold-text not-italic">at home.</em>
        </h2>
        <p className="mt-6 text-lg text-muted-foreground max-w-xl mx-auto">
          Explore our collection and order online, or book a home trial.
        </p>
        <Link
          to="/collections"
          className="mt-10 inline-flex items-center gap-3 px-10 py-5 gradient-royal text-primary-foreground rounded-full text-sm uppercase tracking-[0.25em] shadow-luxe hover:scale-105 transition"
        >
          View All Collections <ArrowRight size={16} />
        </Link>
      </section>
    </>
  );
}

export default HomePage;
