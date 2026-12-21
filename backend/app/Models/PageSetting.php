<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\Translatable\HasTranslations;

class PageSetting extends Model implements HasMedia
{
    use HasTranslations, InteractsWithMedia;

    public array $translatable = ['hero_title', 'hero_subtitle', 'rental_disabled_message'];

    protected $fillable = [
        'key',
        'label',
        'hero_title',
        'hero_subtitle',
        'navbar_style',
        'rental_disabled',
        'rental_disabled_message',
    ];

    protected $casts = [
        'rental_disabled' => 'boolean',
    ];

    /**
     * The frontend's built-in hero photo per page (frontend/public/heroes,
     * see frontend/src/lib/heroes.ts — keep both in sync), shown on the site
     * while no image is uploaded here. Exposed so the admin can show what a
     * page currently displays instead of an empty slot.
     */
    public const DEFAULT_HEROES = [
        'venta' => '/heroes/venta.webp',
        'alquiler' => '/heroes/hero-alquileres-todos.webp',
        'nuestras-propiedades' => '/heroes/hero_propiedades.webp',
        'desarrollos' => '/heroes/hero_propiedades.webp',
        'quienes-somos' => '/heroes/bg-about-new.webp',
        'contacto' => '/heroes/bg-about-new.webp',
    ];

    public function defaultHeroUrl(): ?string
    {
        $path = self::DEFAULT_HEROES[$this->key] ?? null;
        $frontend = config('services.frontend.url');

        return $path && $frontend ? rtrim($frontend, '/').$path : null;
    }

    public function registerMediaCollections(): void
    {
        // Background photo behind the page's title (single image).
        $this->addMediaCollection('hero')->singleFile();
    }

    public function registerMediaConversions(?Media $media = null): void
    {
        // Section is h-[60vh] w-full, full-bleed. 1920 covers the full width
        // at common desktop viewports; 1080 tall covers 60vh up to a ~1800px-tall
        // (i.e. very large) screen without excessive cropping.
        $this->addMediaConversion('desktop')
            ->fit(Fit::Crop, 1920, 1080)
            ->format('webp')
            ->nonQueued();

        // Mobile viewports are narrow (~375-430px) but 60vh is still tall relative
        // to that width, so the visible crop is closer to portrait (~3:4) than the
        // desktop's landscape crop — a plain downscale of the desktop crop would
        // lose too much of a landscape photo's subject.
        $this->addMediaConversion('mobile')
            ->fit(Fit::Crop, 828, 1104)
            ->format('webp')
            ->nonQueued();
    }
}
