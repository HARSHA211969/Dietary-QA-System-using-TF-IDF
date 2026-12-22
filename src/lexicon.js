/**
 * Words that mark a question as being about food, diet or nutrition.
 * A question with none of them is refused, however many of its other words
 * happen to occur somewhere in the books.
 */
const { stem, tokenize } = require("./tfidf");

const FOODS = (
  "rice wheat ragi jowar bajra maize millet oats barley quinoa bread chapati roti idli dosa upma poha porridge pasta " +
  "noodles cereal grain pulse dal lentil legume bean pea chickpea soy soya soybean tofu gram nut almond walnut peanut " +
  "groundnut cashew pistachio seed flaxseed linseed sesame sunflower milk curd yogurt buttermilk cheese paneer butter " +
  "ghee cream whey egg meat beef pork mutton chicken poultry fish salmon sardine mackerel tuna prawn seafood liver " +
  "fruit apple banana mango orange papaya guava grape lemon lime citrus berry strawberry watermelon pomegranate amla date raisin " +
  "vegetable spinach amaranth broccoli cabbage cauliflower carrot tomato potato onion garlic ginger pumpkin gourd " +
  "brinjal okra beetroot radish cucumber pepper mushroom drumstick coriander turmeric spice sugar jaggery honey salt " +
  "oil mustard olive coconut chocolate cake biscuit sweet snack pickle juice tea coffee alcohol beer wine"
).split(" ");

const TOPICS = (
  "food diet dietary dietician eat eating meal breakfast lunch dinner nutrition nutrient nutritious nutritional calorie " +
  "protein amino carbohydrate starch glucose fructose lactose fat lipid cholesterol omega saturated unsaturated trans fiber " +
  "vitamin mineral calcium iron zinc iodine magnesium potassium sodium phosphorus selenium copper folate folic " +
  "thiamine thiamin riboflavin niacin biotin retinol carotene ascorbic antioxidant electrolyte supplement probiotic prebiotic " +
  "digestion digest metabolism metabolic appetite hunger obesity overweight weight bmi diabetes insulin glycemic " +
  "hypertension anemia scurvy rickets beriberi pellagra goitre osteoporosis kwashiorkor marasmus malnutrition undernutrition " +
  "deficiency constipation diarrhea gout celiac gluten allergy breastfeeding breastfeed breast lactation weaning infant pregnancy " +
  "vegetarian vegan fasting recipe cook cooking boil bake fry steam ferment sprout hydration dehydration drink beverage " +
  "rda heart kidney bone bloodglucose"
).split(" ");

const foods = new Set(FOODS.map(stem));
const topics = new Set([...foods, ...TOPICS.map(stem)]);

module.exports = {
  /** Distinct foods named in a text. */
  foodsIn: (text) => new Set(tokenize(text).filter((t) => foods.has(t))),
  isTopicTerm: (term) => topics.has(term) || /^vit[a-k]\d*$/.test(term),
};
