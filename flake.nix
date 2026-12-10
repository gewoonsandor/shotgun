{
  description = "Shotgun dev shell";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" "x86_64-darwin" ];
      forAll = f: nixpkgs.lib.genAttrs systems (s: f nixpkgs.legacyPackages.${s});
    in {
      devShells = forAll (pkgs: {
        default = pkgs.mkShell {
          packages = with pkgs; [ bun nodejs_22 biome esbuild postgresql librsvg ];
          # npm's prebuilt Biome/esbuild binaries can't run on NixOS; use the nixpkgs ones.
          BIOME_BINARY = "${pkgs.biome}/bin/biome";
          ESBUILD_BINARY_PATH = "${pkgs.esbuild}/bin/esbuild";
          shellHook = ''
            export DATABASE_URL="''${DATABASE_URL:-postgres://shotgun:shotgun@localhost:5432/shotgun}"
          '';
        };
      });
    };
}
