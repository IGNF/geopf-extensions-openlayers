# installer un widget dans le processus de build

* Ajouter les CSS pour les themes

`build/webpack/extend.themes.webpack.js`

```js
{
    "Classic" : [
        path.join(rootdir, "src", "packages", "CSS", "Controls/Widget", "GPFwidgetStyle.css")
    ],
    "Dsfr" : [
        path.join(rootdir, "src", "packages", "CSS", "Controls/Widget", "DSFRwidgetStyle.css")
    ]
}
```

* Ajouter le JS du widget

`build/webpack/modules.webpack.config.js`

```js
entry : {
    // Widgets
    "GpfExtOlWidget" : path.join(rootdir, "src", "packages", "Controls/Widget", "Widget.js"),
}
```

* Déclarer le widget dans la liste des contrôles

`build/webpack/controls.webpack.config.js`

```js
case "Widget":
    // ras
    break;
```

* Ajouter l'entrée dans le bundle

`src/packages/bundle.js`

```js
import Widget from "./Controls/Widget/Widget";
Ol.control.Widget = Widget;
```

* Ajouter l'entrée dans l'index

`src/index.js`

```js
export { default as Widget } from "./packages/Controls/Widget/Widget";
```

* Creer un exemple (classique et/ou dsfr)

`samples-src/pages/tests/Widget/`

* Ajouter le widget les exemples par defauts

`samples-src/pages/tests/Default/`

```js
var widget = new ol.control.Widget({
    position : "top-left"
});
map.addControl(widget);
```

pour les modules :

```html
<link rel="stylesheet" href="{{ baseurl }}/dist/modules/GpfExtOlWidget.css" />
<script src="{{ baseurl }}/dist/modules/GpfExtOlWidget.js"></script>
```

* Ajouter le widget dans les demos par framework

* Ajouter la classe metier et le DOM du widget

`src/packages/Controls/<Widget>/<Widget>.js` et `<Widget>DOM.js`
> On peut partir des templates (`snippets/widgets/Controls/WidgetForm` ou `WidgetEntries`) !
> Mais, il faut renommer `Widget` / `widget` (fichiers + contenu) :
> `widget.js` devient `<Widget>.js`, `widgetDOM.js` devient `<Widget>DOM.js`.
> Ne pas renommer la ligne marquée `NE PAS RENOMMER` (import du mixin commun `../Widget`).

* Ajouter la CSS du widget

`src/packages/CSS/Controls/<Widget>/`
> On peut partir des templates (`snippets/widgets/CSS/WidgetForm` ou `WidgetEntries`) !
> Mais, il faut renommer `widget` (fichiers + contenu) : `GPF<widget>.css`, `GPF<widget>Style.css`, `DSFR<widget>Style.css`.


