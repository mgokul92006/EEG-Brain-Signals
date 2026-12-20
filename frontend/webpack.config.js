const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

const backendTarget = process.env.BACKEND_URL || 'http://127.0.0.1:8001';

module.exports = (env, argv) => {
  const isProd = argv.mode === 'production';

  return {
    entry: path.resolve(__dirname, 'src/main.jsx'),
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: isProd ? 'static/app.[contenthash:8].js' : 'static/app.js',
      publicPath: '/',
      clean: true,
    },
    resolve: {
      extensions: ['.js', '.jsx'],
    },
    module: {
      rules: [
        {
          test: /\.(js|jsx)$/,
          exclude: /node_modules/,
          use: {
            loader: 'babel-loader',
            options: {
              presets: [
                ['@babel/preset-env', { targets: 'defaults' }],
                ['@babel/preset-react', { runtime: 'automatic' }],
              ],
            },
          },
        },
        {
          test: /\.css$/,
          use: [MiniCssExtractPlugin.loader, 'css-loader'],
        },
      ],
    },
    plugins: [
      new HtmlWebpackPlugin({
        template: path.resolve(__dirname, 'public/index.html'),
      }),
      new MiniCssExtractPlugin({
        filename: isProd ? 'static/styles.[contenthash:8].css' : 'static/styles.css',
      }),
    ],
    devServer: {
      port: 5173,
      historyApiFallback: true,
      proxy: [
        {
          context: [
            '/auth',
            '/api',
            '/latest',
            '/status',
            '/set_label',
            '/train',
            '/assistant',
            '/assets',
            '/sw.js',
            '/vapid-key.js',
            '/health',
            '/healthz',
            '/model',
          ],
          target: backendTarget,
        },
      ],
    },
  };
};
