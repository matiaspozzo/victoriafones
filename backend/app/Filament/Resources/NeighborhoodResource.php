<?php

namespace App\Filament\Resources;

use App\Filament\Resources\NeighborhoodResource\Pages;
use App\Filament\Resources\NeighborhoodResource\RelationManagers\FaqsRelationManager;
use App\Models\Neighborhood;
use Dotswan\MapPicker\Fields\Map;
use Filament\Forms;
use Filament\Forms\Form;
use Filament\Resources\Concerns\Translatable;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;
use Illuminate\Support\Str;

class NeighborhoodResource extends Resource
{
    use Translatable;

    protected static ?string $model = Neighborhood::class;

    protected static ?string $navigationIcon = 'heroicon-o-map';

    protected static ?string $navigationLabel = 'Barrios';

    protected static ?string $modelLabel = 'Barrio';

    protected static ?string $pluralModelLabel = 'Barrios';

    public static function getTranslatableLocales(): array
    {
        return ['es', 'en', 'pt'];
    }

    public static function form(Form $form): Form
    {
        return $form
            ->schema([
                Forms\Components\Select::make('parent_id')
                    ->label('Barrio padre')
                    ->options(fn () => Neighborhood::indentedOptions())
                    ->searchable(),
                Forms\Components\TextInput::make('name')
                    ->label('Nombre')
                    ->required()
                    ->live(onBlur: true)
                    ->afterStateUpdated(fn (Forms\Set $set, ?string $state) => $set('slug', Str::slug($state)))
                    ->columnSpanFull(),
                Forms\Components\TextInput::make('slug')
                    ->label('Slug')
                    ->required()
                    ->unique(ignoreRecord: true),
                Forms\Components\Textarea::make('description')
                    ->label('Descripción')
                    ->helperText('Se muestra en la página de listado de este barrio (bloque título + descripción). Para dar formato: **negrita**, __subrayado__, *cursiva*.')
                    ->rows(4)
                    ->columnSpanFull(),
                Forms\Components\SpatieMediaLibraryFileUpload::make('hero')
                    ->label('Imagen de fondo')
                    ->collection('hero')
                    ->image()
                    ->helperText('Se muestra en la página de listado de este barrio. Se recorta automáticamente a 1920×1080 en desktop y 828×1104 en mobile (desde el centro) y se convierte a WebP. Si no se sube ninguna, se usa la imagen por defecto de la zona.')
                    ->columnSpanFull(),
                Forms\Components\Select::make('navbar_style')
                    ->label('Color del menú (antes de hacer scroll)')
                    ->options(['white' => 'Blanco', 'blue' => 'Azul'])
                    ->default('white')
                    ->required()
                    ->helperText('Elegí azul si la imagen de fondo es clara y el menú blanco no se lee bien. Una vez que se hace scroll, el menú siempre queda azul sólido con texto blanco.')
                    ->columnSpanFull(),
                Forms\Components\TextInput::make('order')
                    ->label('Orden')
                    ->integer()
                    ->minValue(0)
                    ->default(0),
                Forms\Components\TextInput::make('center_lat')
                    ->label('Latitud central')
                    ->numeric(),
                Forms\Components\TextInput::make('center_lng')
                    ->label('Longitud central')
                    ->numeric(),
                Forms\Components\Section::make('Área en el mapa')
                    ->description('Dibujá el contorno del barrio. Si está activado, el mapa público muestra el área sombreada con el nombre del barrio.')
                    ->schema([
                        Forms\Components\Toggle::make('show_on_map')
                            ->label('Mostrar área y nombre en el mapa')
                            ->helperText('Necesita un polígono dibujado o, al menos, latitud/longitud central (en ese caso solo se muestra el nombre).')
                            ->inline(false),
                        Map::make('polygon_map')
                            ->label('Contorno del barrio')
                            ->columnSpanFull()
                            ->dehydrated(false)
                            ->defaultLocation(latitude: -34.83, longitude: -54.66) // José Ignacio
                            ->zoom(13)
                            ->showMarker(false)
                            ->clickable(false)
                            ->geoMan(true)
                            ->geoManEditable(true)
                            ->drawPolygon(true)
                            ->drawMarker(false)
                            ->drawCircleMarker(false)
                            ->drawCircle(false)
                            ->drawPolyline(false)
                            ->drawRectangle(true)
                            ->drawText(false)
                            ->rotateMode(false)
                            ->cutPolygon(false)
                            ->editPolygon(true)
                            ->deleteLayer(true)
                            ->dragMode(true)
                            ->setColor('#183c5a')
                            ->setFilledColor('#183c5a')
                            ->afterStateHydrated(function (Map $component, $state, $record) {
                                if ($record && $record->center_lat && $record->center_lng) {
                                    $component->state([
                                        'lat' => (float) $record->center_lat,
                                        'lng' => (float) $record->center_lng,
                                        'geojson' => $record->polygon,
                                    ]);
                                } elseif ($record && $record->polygon) {
                                    $component->state(['geojson' => $record->polygon]);
                                }
                            })
                            ->afterStateUpdated(function (callable $set, $state) {
                                $geojson = $state['geojson'] ?? null;
                                $set('polygon', filled($geojson['features'] ?? null) ? $geojson : null);
                            })
                            ->live(),
                        Forms\Components\Hidden::make('polygon'),
                    ]),
                Forms\Components\Section::make('SEO')
                    ->description('Metadatos para buscadores y para la vista previa al compartir el link (WhatsApp, redes sociales).')
                    ->schema([
                        Forms\Components\TextInput::make('seo_title')
                            ->label('SEO Title')
                            ->columnSpanFull(),
                        Forms\Components\Textarea::make('seo_description')
                            ->label('SEO Description')
                            ->columnSpanFull(),
                        Forms\Components\SpatieMediaLibraryFileUpload::make('og_image')
                            ->label('Imagen para compartir (OG image)')
                            ->collection('og_image')
                            ->image()
                            ->helperText('Se recorta automáticamente a 1200×630, el tamaño estándar para vistas previas. Si no se sube ninguna, se usa la imagen del sitio por defecto.')
                            ->columnSpanFull(),
                    ]),
            ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->defaultPaginationPageOption(25)
            ->columns([
                Tables\Columns\SpatieMediaLibraryImageColumn::make('hero')
                    ->collection('hero')
                    ->conversion('desktop')
                    ->square()
                    ->size(56)
                    ->label('Imagen'),
                Tables\Columns\TextColumn::make('name')
                    ->label('Nombre')
                    ->searchable(),
                Tables\Columns\TextColumn::make('parent.name')
                    ->label('Padre'),
                Tables\Columns\TextColumn::make('slug')
                    ->label('Slug')
                    ->searchable(),
                Tables\Columns\TextColumn::make('seo_title')
                    ->label('SEO Title')
                    ->limit(40)
                    ->tooltip(fn (?string $state): ?string => $state)
                    ->placeholder('Sin completar'),
                Tables\Columns\TextColumn::make('seo_description')
                    ->label('Meta Description')
                    ->limit(50)
                    ->tooltip(fn (?string $state): ?string => $state)
                    ->placeholder('Sin completar'),
                Tables\Columns\TextColumn::make('order')
                    ->label('Orden')
                    ->sortable(),
            ])
            ->defaultSort('order')
            ->actions([
                Tables\Actions\EditAction::make()->label('Editar'),
                Tables\Actions\DeleteAction::make()->modalDescription('¿Estás seguro de que querés eliminar este barrio? Esta acción no se puede deshacer.'),
            ])
            ->bulkActions([
                Tables\Actions\BulkActionGroup::make([
                    Tables\Actions\DeleteBulkAction::make(),
                ]),
            ]);
    }

    public static function getRelations(): array
    {
        return [
            FaqsRelationManager::class,
        ];
    }

    public static function getPages(): array
    {
        return [
            'index' => Pages\ListNeighborhoods::route('/'),
            'create' => Pages\CreateNeighborhood::route('/create'),
            'edit' => Pages\EditNeighborhood::route('/{record}/edit'),
        ];
    }
}
