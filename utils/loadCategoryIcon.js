const loadCategoryIcon = (categoryName) => {
  const context = require.context('../assets/icons', false, /\.(png|jpe?g|svg)$/);
  const image = context.keys().find(filename => filename.includes(`${categoryName.toLowerCase()}_tag`));

  return image ? context(image).default : null;
};

export default loadCategoryIcon;
