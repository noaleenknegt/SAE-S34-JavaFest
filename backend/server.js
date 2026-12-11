const express = require('express');
const cors = require('cors');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUI = require('swagger-ui-express');

const routesBoutique = require('./routes/boutique.routes');
const routesBilletterie = require('./routes/billetterie.routes');
const routesPrestataire = require('./routes/prestataire.routes');
const { routeInconnue, gestionnaireErreurs } = require('./middlewares/error.middleware');

const swaggerOptions = swaggerJsdoc({
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'API test',
            version: '1.0.0',
        },
        servers: [
            {
                url: 'http://localhost:3000',
            },
        ],
    },
    apis: ['./routes/*.js', './server.js'],
});


const app = express();
const PORT = process.env.PORT || 3000;


app.use("/docs", swaggerUI.serve, swaggerUI.setup(swaggerOptions));

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

app.use('/api/boutique',routesBoutique);
app.use('/api/billetterie', routesBilletterie);
app.use('/api/prestataires', routesPrestataire);

app.use(routeInconnue);
app.use(gestionnaireErreurs);

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Api backend de JavaFest http://localhost:${PORT}`);
    });
}

module.exports = app;
