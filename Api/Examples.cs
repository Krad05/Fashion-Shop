using Microsoft.OpenApi.Any;
using Microsoft.OpenApi.Models;
using Swashbuckle.AspNetCore.SwaggerGen;

public sealed class ProductExample : ISchemaFilter
{
    public void Apply(OpenApiSchema schema, SchemaFilterContext context)
    {
        if (context.Type != typeof(ProductInput)) return;
        schema.Example = new OpenApiObject
        {
            ["name"] = new OpenApiString("Áo thun Cotton"),
            ["price"] = new OpenApiLong(250000),
            ["images"] = new OpenApiArray(),
            ["description"] = new OpenApiString("Áo thun unisex form rộng")
        };
    }
}
