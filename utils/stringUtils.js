const formatProductTitleToImage = (str) => {
  return str
   .toLowerCase()
   .replace(/\s+/g, '_')
   .replace(/[^\w_]+/g, '');
}

const decodeHtmlEntities = (str) => {
  const textarea = document.createElement('textarea');
  textarea.innerHTML = str;
  return textarea.value;
}

module.exports = {
  formatProductTitleToImage,
  decodeHtmlEntities,
}