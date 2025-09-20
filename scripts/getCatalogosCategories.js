/**
 * @file getCatalogosCategories.js
 * @description Script to fetch all categories from Catalogos Promocionales API and generate mapping file
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

class CatalogosCategoryMapper {
    constructor() {
        this.api = axios.create({
            baseURL: 'https://api.cataprom.com/rest',
        });
    }

    async fetchCategories() {
        try {
            console.log('Fetching categories from Catalogos Promocionales API...');
            const response = await this.api.get('/categorias');
            
            if (response.data.hayError) {
                throw new Error(`API Error: ${response.data.mensajeError}`);
            }

            const categories = response.data.resultado;
            console.log(`Found ${categories.length} categories`);
            
            return categories;
        } catch (error) {
            console.error('Error fetching categories:', error.message);
            throw error;
        }
    }

    generateMappingTemplate(categories) {
        const mapping = {};
        
        categories.forEach(category => {
            mapping[category.nombre] = {
                "targetCategory": "",
                "targetSubcategory": ""
            };
        });

        return mapping;
    }

    async generateMappingFile() {
        try {
            const categories = await this.fetchCategories();
            const mapping = this.generateMappingTemplate(categories);
            
            const outputPath = path.join(__dirname, '../sync/mappings/catalogos_category_map.json');
            fs.writeFileSync(outputPath, JSON.stringify(mapping, null, 2));
            
            console.log(`Mapping template generated at: ${outputPath}`);
            console.log('Please edit the file to map Catalogos categories to your internal categories');
            
            return mapping;
        } catch (error) {
            console.error('Failed to generate mapping file:', error.message);
            throw error;
        }
    }
}

if (require.main === module) {
    const mapper = new CatalogosCategoryMapper();
    mapper.generateMappingFile()
        .then(() => process.exit(0))
        .catch(error => {
            console.error('Script failed:', error.message);
            process.exit(1);
        });
}

module.exports = CatalogosCategoryMapper;