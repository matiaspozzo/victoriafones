<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    // The /desarrollos listing had a hardcoded hero photo and no row here, so
    // the client had no way to change it from "Encabezados de páginas".
    public function up(): void
    {
        if (DB::table('page_settings')->where('key', 'desarrollos')->exists()) {
            return;
        }

        DB::table('page_settings')->insert([
            'key' => 'desarrollos',
            'label' => 'Desarrollos',
            'hero_title' => json_encode([
                'es' => 'Desarrollos',
                'en' => 'Developments',
                'pt' => 'Empreendimentos',
            ]),
            'navbar_style' => 'white',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('page_settings')->where('key', 'desarrollos')->delete();
    }
};
