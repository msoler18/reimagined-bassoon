const parseDimensionsAndWeight = (data) => {

  let cleanedData = data.replace(/&nbsp;/g, ' ');

  cleanedData = cleanedData.replace(/<br>/g, '');

  cleanedData = cleanedData.replace(/\s+/g, ' ').trim();

  const [ dimensions, weight ] = cleanedData.split('/');

  const cleanedDimensions = dimensions
    .replace(/X/g, 'x')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanedWeight = weight ? weight.trim() : null;

  return {
    dimensions: cleanedDimensions,
    weight: cleanedWeight,
  };

}

module.exports = parseDimensionsAndWeight;